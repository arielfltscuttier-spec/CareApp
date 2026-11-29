import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Briefcase, Search, UserCheck, ShieldCheck, FileCheck, Printer, Save, 
  Plus, CheckCircle, AlertTriangle, AlertOctagon, UserPlus, Eye, 
  ArrowLeft, Check, RefreshCw, Zap, Building2, HardHat, FileText, ClipboardList,
  Calendar, X, Tag, ChevronRight, Download, Upload, FileSpreadsheet, Edit3, History,
  Clock, CheckCircle2, Bookmark
} from 'lucide-react';
import { Patient, calculateAgeFromBirthDate, patientAgeLabel } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import { todayStr } from '../utils/format';
import { 
  OccupationalEvaluation, ExamType, AptitudeStatus, 
  OccupationalRiskFactors, OccupationalAntecedents, 
  OccupationalPhysicalExam, OccupationalStudies, CompanyPreset
} from '../types/occupational';
import { OccupationalPreviewModal } from './OccupationalPreviewModal';
import { ExcelWorkerImportModal } from './ExcelWorkerImportModal';
import { CompanyPresetModal } from './CompanyPresetModal';
import { CompanyReportModal } from './CompanyReportModal';
import { findCie, mergeAntecedents } from '../utils/episodes';
import { WorkerClinicalHistoryDrawer } from './WorkerClinicalHistoryDrawer';
import { appLocale } from '../i18n';

interface OccupationalModuleProps {
  patients: Patient[];
  onSavePatient: (patients: Patient[]) => void;
  companies: CompanyPreset[];
  onSaveCompanies: (companies: CompanyPreset[]) => void;
  onBackToMainMenu: () => void;
  notify: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

// Patologías de base sugeridas para selección rápida con 1 clic
const SUGGESTED_PATHOLOGIES = [
  'Hipertensión Arterial',
  'Síndrome Metabólico',
  'Diabetes Mellitus Tipo 2',
  'Lupus Eritematoso Sistémico',
  'Dislipidemia Mixta',
  'Asma Bronquial',
  'Hipotiroidismo',
  'Hernia Discal Lumbar',
  'Obesidad Grado I',
  'Gastritis Crónica'
];

// Empresas estándar preconfiguradas
interface FormState {
  companyName: string;
  companyRuc: string;
  jobPosition: string;
  seniority: string;
  workShift: string;
  examType: ExamType;
  status: 'draft' | 'completed';
  riskFactors: OccupationalRiskFactors;
  antecedents: OccupationalAntecedents;
  vitals: { bp_systolic: string; bp_diastolic: string; pulse: string; weight: string; height: string };
  physicalExam: OccupationalPhysicalExam;
  studies: OccupationalStudies;
  aptitude: AptitudeStatus | '';
  restrictionsDetail: string;
  employerRecommendations: string;
  workerRecommendations: string;
}

const NORMAL_EXAM = {
  cabezaCuello: 'Sin particularidades. Simétrico, sin adenopatías.',
  audicionOtoscopia: 'Normoacusia bilateral. Conductos libres.',
  cardiovascular: 'R1 y R2 normofonéticos. Sin soplos audibles.',
  respiratorio: 'Murmullo vesicular conservado en ambos campos. Sin ruidos agregados.',
  abdomenParedes: 'Blando, indoloro. Sin hernias ni visceromegalias palpables.',
  columnaOsteomuscular: 'Eje vertebral conservado, arcos de movilidad completos. Maniobra de Lasègue negativa bilateral. Fuerza muscular 5/5.',
  extremidadesVarices: 'Simétricas, pulsos periféricos presentes, sin várices prominentes ni edemas.',
  sistemaNervioso: 'Lúcido, orientado. Reflejos osteotendinosos conservados. Romberg negativo.',
  pielFaneras: 'Íntegra, sin lesiones dérmicas ni dermatitis de contacto activa.',
};

/** Ficha completamente en blanco: nada viene pre-cargado como si se hubiera medido. */
const emptyForm = (): FormState => ({
  companyName: '',
  companyRuc: '',
  jobPosition: '',
  seniority: '',
  workShift: '',
  examType: 'Ingreso / Preempleo',
  status: 'draft',
  riskFactors: { fisicos: false, quimicos: false, biologicos: false, ergonomicos: false, psicosociales: false, observacionesRiesgo: '' },
  antecedents: { basePathologies: [], regularMedication: '', surgicalTrauma: '', declaredWorkAccidents: '', declaredOccupationalDiseases: '' },
  vitals: { bp_systolic: '', bp_diastolic: '', pulse: '', weight: '', height: '' },
  physicalExam: {
    normalityDefault: false, cabezaCuello: '', agudezaVisualOD: '', agudezaVisualOI: '', conLentes: false, audicionOtoscopia: '',
    cardiovascular: '', respiratorio: '', abdomenParedes: '', columnaOsteomuscular: '', extremidadesVarices: '', sistemaNervioso: '',
    pielFaneras: '', hallazgosPatologicos: '',
  },
  studies: {
    hemograma: '', perfilLipidico: '', orinaSimple: '', ecgResultado: '', evaluacionVisual: '', audiometria: '', espirometria: '',
    estudiosExtrasAportados: '', otrosEstudios: '',
  },
  aptitude: '',
  restrictionsDetail: '',
  employerRecommendations: '',
  workerRecommendations: '',
});

const ageText = (p: Patient) => (patientAgeLabel(p) ? `${patientAgeLabel(p)} años` : 'edad no registrada');

export const OccupationalModule: React.FC<OccupationalModuleProps> = ({
  patients,
  onSavePatient,
  companies,
  onSaveCompanies,
  onBackToMainMenu,
  notify,
}) => {
  const profile = useDoctor();
  const [ciSearch, setCiSearch] = useState('');
  const [workerListFilter, setWorkerListFilter] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const selectedPatient = useMemo(() => patients.find(p => p.id === selectedPatientId) || null, [patients, selectedPatientId]);
  const setSelectedPatient = (p: Patient | null) => setSelectedPatientId(p ? p.id : null);
  const [activeTab, setActiveTab] = useState<'admission' | 'evaluation' | 'registry'>('admission');
  const [printEvaluation, setPrintEvaluation] = useState<OccupationalEvaluation | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Modales adicionales solicitados (Excel, Empresas, Historial)
  const [showExcelImportModal, setShowExcelImportModal] = useState(false);
  const [showCompanyReport, setShowCompanyReport] = useState(false);
  const [showCompanyPresetModal, setShowCompanyPresetModal] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);

  // Modal para editar datos personales del trabajador
  const [showEditPatientModal, setShowEditPatientModal] = useState(false);
  const [editingPatientData, setEditingPatientData] = useState({
    id: '',
    fullName: '',
    birthDate: '',
    age: '',
    gender: 'M' as 'M' | 'F' | 'O',
    phone: '',
    origin: '',
  });

  // Empresas guardadas (se guardan en el servidor junto con los pacientes)
  const savedCompanies = companies;
  const handleSaveCompanyList = (list: CompanyPreset[]) => onSaveCompanies(list);

  // Identificador de la evaluación actualmente en edición (para no duplicar al guardar)
  const [activeEvaluationId, setActiveEvaluationId] = useState<string | number | null>(null);
  const [lastSavedTimestamp, setLastSavedTimestamp] = useState<string | null>(null);

  // Input para escribir nueva enfermedad de base en anamnesis
  const [customPathologyInput, setCustomPathologyInput] = useState('');

  // Registro de nuevo trabajador
  const [quickWorkerData, setQuickWorkerData] = useState({
    id: '',
    fullName: '',
    birthDate: '',
    age: '',
    gender: 'M' as 'M' | 'F',
    phone: '',
    origin: '',
  });

  // Estado del formulario de evaluación laboral
  const [formData, setFormData] = useState<FormState>(emptyForm);
  const [activeEvalMeta, setActiveEvalMeta] = useState<{ date: string; createdAt: string; workerNotificationSigned: boolean } | null>(null);

  // Detección de cambios sin guardar
  const baselineRef = useRef<string>(JSON.stringify(emptyForm()));
  const markClean = (f: FormState) => { baselineRef.current = JSON.stringify(f); };
  const isDirty = () => !!selectedPatient && JSON.stringify(formData) !== baselineRef.current;
  const confirmDiscard = () =>
    !isDirty() || window.confirm('Hay datos de la ficha sin guardar. ¿Desea descartarlos?\n\nAceptar = descartar · Cancelar = seguir editando (use "Guardar Borrador" para conservarlos).');

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  });

  const goBackToMenu = () => { if (confirmDiscard()) onBackToMainMenu(); };

  // Cálculo de IMC automático
  const bmiCalculated = useMemo(() => {
    const w = parseFloat(formData.vitals.weight);
    const h = parseFloat(formData.vitals.height) / 100;
    if (w && h && h > 0) return (w / (h * h)).toFixed(1);
    return '--';
  }, [formData.vitals.weight, formData.vitals.height]);

  // Manejo de cambio en fecha de nacimiento con cálculo automático de edad
  const handleBirthDateChange = (dateVal: string) => {
    const autoAge = calculateAgeFromBirthDate(dateVal);
    setQuickWorkerData(prev => ({
      ...prev,
      birthDate: dateVal,
      age: autoAge ? String(autoAge) : prev.age,
    }));
  };

  // Cargar una evaluación existente en el formulario para edición
  const loadEvaluationIntoForm = (evaluation: OccupationalEvaluation) => {
    const base = emptyForm();
    const next: FormState = {
      companyName: evaluation.companyName || '',
      companyRuc: evaluation.companyRuc || '',
      jobPosition: evaluation.jobPosition || '',
      seniority: evaluation.seniority || '',
      workShift: evaluation.workShift || '',
      examType: evaluation.examType || 'Ingreso / Preempleo',
      status: evaluation.status || 'completed',
      riskFactors: { ...base.riskFactors, ...(evaluation.riskFactors || {}) },
      antecedents: { ...base.antecedents, ...(evaluation.antecedents || {}) },
      vitals: {
        bp_systolic: evaluation.vitals?.bp_systolic || '',
        bp_diastolic: evaluation.vitals?.bp_diastolic || '',
        pulse: evaluation.vitals?.pulse || '',
        weight: evaluation.vitals?.weight || '',
        height: evaluation.vitals?.height || '',
      },
      physicalExam: { ...base.physicalExam, ...(evaluation.physicalExam || {}) },
      studies: { ...base.studies, ...(evaluation.studies || {}) },
      aptitude: evaluation.aptitude || '',
      restrictionsDetail: evaluation.restrictionsDetail || '',
      employerRecommendations: evaluation.employerRecommendations || '',
      workerRecommendations: evaluation.workerRecommendations || '',
    };
    setActiveEvaluationId(evaluation.id);
    setActiveEvalMeta({ date: evaluation.date, createdAt: evaluation.createdAt, workerNotificationSigned: !!evaluation.workerNotificationSigned });
    setFormData(next);
    markClean(next);
    setLastSavedTimestamp(evaluation.lastEditedAt || evaluation.date || null);
    setActiveTab('evaluation');
  };

  // Iniciar una nueva evaluación en blanco para el trabajador actual
  const handleStartNewBlankEvaluation = (patient: Patient) => {
    setActiveEvaluationId(null);
    setActiveEvalMeta(null);
    setLastSavedTimestamp(null);
    const next = emptyForm();
    // Si ya tuvo una evaluación, se reutilizan solo datos "estables" (empresa, puesto, riesgos, patologías). Examen y estudios quedan en blanco.
    const prevEval = (patient.occupationalHistory || []).find(e => e.status !== 'draft') || (patient.occupationalHistory || [])[0];
    if (prevEval) {
      next.companyName = prevEval.companyName || '';
      next.companyRuc = prevEval.companyRuc || '';
      next.jobPosition = prevEval.jobPosition || '';
      next.workShift = prevEval.workShift || '';
      next.riskFactors = { ...next.riskFactors, ...(prevEval.riskFactors || {}) };
      next.antecedents.basePathologies = [...(prevEval.antecedents?.basePathologies || [])];
      next.antecedents.regularMedication = prevEval.antecedents?.regularMedication || '';
      next.examType = 'Periódico Anual';
    } else {
      next.antecedents.basePathologies = (patient.structuredAntecedents || []).map(a => a.name).filter(Boolean);
    }
    setFormData(next);
    markClean(next);
    setActiveTab('evaluation');
    notify(`Nueva ficha en blanco para ${patient.fullName}. Complete los datos y guarde en cualquier momento.`, 'info');
  };

  // Seleccionar trabajador y restaurar automáticamente sus datos guardados (Requisito 1 y 2)
  const selectWorkerAndRestoreData = (worker: Patient) => {
    if (!confirmDiscard()) return;
    setSelectedPatient(worker);
    const latest = worker.occupationalHistory && worker.occupationalHistory.length > 0 ? worker.occupationalHistory[0] : null;
    if (latest && latest.status === 'draft') {
      loadEvaluationIntoForm(latest);
      notify(`Borrador de ${worker.fullName} cargado. Puede continuar donde lo dejó.`, 'success');
    } else {
      handleStartNewBlankEvaluation(worker);
    }
  };

  // Búsqueda instantánea de trabajador por Cédula (Base compartida)
  const handleSearchByCi = (ciToSearch: string) => {
    const cleanCi = ciToSearch.trim();
    if (!cleanCi) return;

    const found = patients.find(p => p.id.toLowerCase() === cleanCi.toLowerCase());
    if (found) {
      selectWorkerAndRestoreData(found);
    } else {
      setSelectedPatient(null);
      setQuickWorkerData(prev => ({ ...prev, id: cleanCi }));
      setActiveTab('admission');
      notify(`Cédula ${cleanCi} no registrada. Ingrese los datos para el alta rápida o importe desde Excel.`, 'info');
    }
  };

  // Crear trabajador individual en la base compartida de pacientes
  const handleCreateWorker = () => {
    if (!quickWorkerData.fullName || !quickWorkerData.id) {
      return notify('Cédula y Nombre Completo son obligatorios.', 'error');
    }

    if (patients.some(p => p.id === quickWorkerData.id.trim())) {
      return notify('Ya existe un paciente o trabajador con esta cédula.', 'error');
    }

    const calculatedAge = quickWorkerData.birthDate 
      ? calculateAgeFromBirthDate(quickWorkerData.birthDate) 
      : quickWorkerData.age;

    const newWorker: Patient = {
      id: quickWorkerData.id.trim(),
      fullName: quickWorkerData.fullName.trim(),
      gender: quickWorkerData.gender,
      birthDate: quickWorkerData.birthDate || undefined,
      age: calculatedAge,
      phone: quickWorkerData.phone || '',
      origin: quickWorkerData.origin || '',
      allergies: '',
      antecedents: '',
      structuredAntecedents: [],
      history: [],
      occupationalHistory: [],
    };

    const updated = [newWorker, ...patients];
    onSavePatient(updated);
    setQuickWorkerData({ id: '', fullName: '', birthDate: '', age: '', gender: 'M', phone: '', origin: '' });
    selectWorkerAndRestoreData(newWorker);
    notify(`Trabajador ${newWorker.fullName} dado de alta. Ya puede completar la evaluación.`, 'success');
  };

  // Abrir modal de edición de datos personales del trabajador
  const handleOpenEditPatientModal = () => {
    if (!selectedPatient) return;
    setEditingPatientData({
      id: selectedPatient.id,
      fullName: selectedPatient.fullName,
      birthDate: selectedPatient.birthDate || '',
      age: patientAgeLabel(selectedPatient),
      gender: selectedPatient.gender,
      phone: selectedPatient.phone || '',
      origin: selectedPatient.origin || '',
    });
    setShowEditPatientModal(true);
  };

  // Guardar cambios en datos personales del trabajador
  const handleSaveEditPatient = () => {
    if (!selectedPatient) return;
    if (!editingPatientData.fullName.trim()) return notify('El nombre no puede estar vacío.', 'error');

    const calculatedAge = editingPatientData.birthDate 
      ? calculateAgeFromBirthDate(editingPatientData.birthDate) 
      : editingPatientData.age;

    const updatedPatients = patients.map(p => {
      if (p.id === selectedPatient.id) {
        return {
          ...p,
          fullName: editingPatientData.fullName.trim(),
          birthDate: editingPatientData.birthDate || undefined,
          age: calculatedAge,
          gender: editingPatientData.gender,
          phone: editingPatientData.phone,
          origin: editingPatientData.origin,
        };
      }
      return p;
    });

    onSavePatient(updatedPatients);
    const refreshed = updatedPatients.find(p => p.id === selectedPatient.id) || null;
    setSelectedPatient(refreshed);
    setShowEditPatientModal(false);
    notify('Datos del trabajador actualizados correctamente.', 'success');
  };

  // CARGA RÁPIDA DE EMPRESA GUARDADA (Requisito 3)
  const handleApplyCompanyPreset = (preset: CompanyPreset) => {
    setFormData(prev => ({
      ...prev,
      companyName: preset.name,
      companyRuc: preset.ruc,
      workShift: preset.workShift || prev.workShift,
      riskFactors: preset.riskFactors ? { ...preset.riskFactors } : prev.riskFactors,
    }));
    notify(`Datos de "${preset.name}" aplicados con éxito.`, 'success');
  };

  // Guardar la empresa actual escrita en el formulario como nueva empresa preset
  const handleSaveCurrentCompanyAsPreset = () => {
    if (!formData.companyName.trim() || !formData.companyRuc.trim()) {
      return notify('Ingrese nombre de empresa y RUC en el formulario primero.', 'error');
    }

    const alreadyExists = savedCompanies.some(c => c.ruc.trim() === formData.companyRuc.trim());
    if (alreadyExists) {
      return notify('Esta empresa (RUC) ya se encuentra registrada en la lista de empresas.', 'info');
    }

    const newPreset: CompanyPreset = {
      id: Date.now().toString(),
      name: formData.companyName.trim(),
      ruc: formData.companyRuc.trim(),
      workShift: formData.workShift,
      commonPositions: [formData.jobPosition],
      riskFactors: { ...formData.riskFactors },
    };

    const updated = [newPreset, ...savedCompanies];
    handleSaveCompanyList(updated);
    notify(`Empresa "${newPreset.name}" guardada. Ahora podrá seleccionarla con 1 clic para futuros trabajadores.`, 'success');
  };

  // Importar nómina masiva de trabajadores desde Excel (Requisito 5)
  const handleImportWorkersFromExcel = (newWorkers: Patient[], companyData?: { companyName: string; companyRuc: string }) => {
    // Merge con pacientes existentes sin duplicar por cédula
    const existingIds = new Set(patients.map(p => p.id.trim()));
    const addedList: Patient[] = [];

    newWorkers.forEach(w => {
      if (!existingIds.has(w.id.trim())) {
        addedList.push(w);
        existingIds.add(w.id.trim());
      }
    });

    const updatedAll = [...addedList, ...patients];
    onSavePatient(updatedAll);

    // Si se importó al menos uno, seleccionar el primero para comenzar a evaluar
    if (addedList.length > 0) {
      selectWorkerAndRestoreData(addedList[0]);
      if (companyData) {
        setFormData(prev => ({ ...prev, companyName: companyData.companyName, companyRuc: companyData.companyRuc }));
      }
    }

    setActiveTab('admission');
  };

  // CARGA RÁPIDA POR EXCEPCIÓN: "CARGAR TODO NORMAL" EN 1 CLIC
  const handleLoadAllNormal = () => {
    setFormData(prev => ({
      ...prev,
      physicalExam: {
        ...prev.physicalExam,
        ...NORMAL_EXAM,
        normalityDefault: true,
      },
    }));
    notify('Examen físico precargado con valores normales estándar. Revíselo y modifique lo que corresponda. La agudeza visual y el dictamen no se tocan.', 'info');
  };

  // Agregar / Quitar patología de base en Bloque 2
  const splitPathologies = (raw: string) => raw.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
  const mergePathologies = (current: string[], raw: string) => {
    const out = [...current];
    splitPathologies(raw).forEach(x => { if (!out.some(o => o.toLowerCase() === x.toLowerCase())) out.push(x); });
    return out;
  };
  const handleAddPathology = (pathology: string) => {
    const clean = pathology.trim();
    if (!clean) return;
    if (formData.antecedents.basePathologies.some(o => o.toLowerCase() === clean.toLowerCase())) {
      setCustomPathologyInput('');
      return notify(`"${clean}" ya está añadida en los antecedentes.`, 'info');
    }
    setFormData(prev => ({
      ...prev,
      antecedents: {
        ...prev.antecedents,
        basePathologies: mergePathologies(prev.antecedents.basePathologies, clean),
      },
    }));
    setCustomPathologyInput('');
  };

  const handleRemovePathology = (indexToRemove: number) => {
    setFormData(prev => ({
      ...prev,
      antecedents: {
        ...prev.antecedents,
        basePathologies: prev.antecedents.basePathologies.filter((_, idx) => idx !== indexToRemove),
      },
    }));
  };

  // AUTO-IMPORTAR ANTECEDENTES Y TRATAMIENTOS DE CONSULTAS PREVIAS (Requisito 4)
  const handleImportAllFromPreviousConsults = (data: {
    pathologies: string[];
    medications: string;
    studies: string;
  }) => {
    setFormData(prev => {
      const mergedPaths = Array.from(new Set([...prev.antecedents.basePathologies, ...data.pathologies]));
      return {
        ...prev,
        antecedents: {
          ...prev.antecedents,
          basePathologies: mergedPaths,
          regularMedication: data.medications || prev.antecedents.regularMedication,
        },
        studies: {
          ...prev.studies,
          estudiosExtrasAportados: data.studies 
            ? `${prev.studies.estudiosExtrasAportados ? prev.studies.estudiosExtrasAportados + ' | ' : ''}Estudios previos: ${data.studies}`
            : prev.studies.estudiosExtrasAportados,
        }
      };
    });
  };

  // Construir objeto de evaluación actual
  const buildCurrentEvaluationObject = (isDraft: boolean = false): OccupationalEvaluation => ({
    id: activeEvaluationId || Date.now(),
    patientId: selectedPatient?.id || '',
    date: activeEvalMeta?.date || todayStr(),
    status: isDraft ? 'draft' : 'completed',
    lastEditedAt: new Date().toLocaleString('es-PY'),
    companyName: formData.companyName.trim(),
    companyRuc: formData.companyRuc.trim(),
    jobPosition: formData.jobPosition.trim(),
    seniority: formData.seniority,
    workShift: formData.workShift,
    examType: formData.examType,
    riskFactors: formData.riskFactors,
    // Si quedó texto escrito en el cuadro de patologías sin apretar "Agregar", se incluye igualmente al guardar.
    antecedents: { ...formData.antecedents, basePathologies: mergePathologies(formData.antecedents.basePathologies, customPathologyInput) },
    vitals: { ...formData.vitals, bmi: bmiCalculated === '--' ? '' : bmiCalculated },
    physicalExam: formData.physicalExam,
    studies: formData.studies,
    aptitude: formData.aptitude,
    restrictionsDetail: formData.aptitude === 'APTO CON RESTRICCIONES' ? formData.restrictionsDetail : '',
    employerRecommendations: formData.employerRecommendations,
    workerRecommendations: formData.workerRecommendations,
    evaluatorDoctor: {
      name: profile.name,
      specialty: profile.occupationalTitle || profile.specialty,
      licenseNumber: profile.license,
    },
    workerNotificationSigned: activeEvalMeta?.workerNotificationSigned ?? false,
    createdAt: activeEvalMeta?.createdAt || new Date().toISOString(),
  });

  // GUARDAR EVALUACIÓN (BORRADOR O DICTAMEN COMPLETO)
  const handleSaveEvaluation = (isDraft: boolean = false) => {
    if (!selectedPatient) return notify('Seleccione o registre un trabajador primero.', 'error');

    if (!isDraft) {
      const v = formData.vitals;
      const missing: string[] = [];
      if (!formData.companyName.trim()) missing.push('empresa');
      if (!formData.jobPosition.trim()) missing.push('puesto de trabajo');
      if (!v.bp_systolic.trim() || !v.bp_diastolic.trim()) missing.push('presión arterial');
      if (!v.pulse.trim()) missing.push('frecuencia cardíaca');
      if (!v.weight.trim() || !v.height.trim()) missing.push('peso y talla');
      if (!formData.aptitude) missing.push('dictamen de aptitud (APTO / APTO CON RESTRICCIONES / NO APTO)');
      if (formData.aptitude === 'APTO CON RESTRICCIONES' && !formData.restrictionsDetail.trim()) missing.push('detalle de la restricción');
      if (missing.length) {
        return notify(`Para emitir el dictamen falta: ${missing.join(', ')}. Si aún no termina, use "Guardar Borrador".`, 'error');
      }
    }

    const evalRecord = buildCurrentEvaluationObject(isDraft);

    const updatedPatients = patients.map(p => {
      if (p.id !== selectedPatient.id) return p;
      const occList: OccupationalEvaluation[] = p.occupationalHistory || [];
      const existingIdx = occList.findIndex(e => e.id === evalRecord.id);
      let newOccList: OccupationalEvaluation[];
      if (existingIdx >= 0) {
        newOccList = [...occList];
        newOccList[existingIdx] = evalRecord;
      } else {
        newOccList = [evalRecord, ...occList];
      }
      // Las patologías de base declaradas pasan a la lista única de antecedentes del paciente.
      const basePaths = (evalRecord.antecedents?.basePathologies || []).filter(x => x.trim()).map(n => ({ code: findCie(n), name: n.trim(), time: '', treatment: false, medication: '', dxDate: evalRecord.date }));
      return { ...p, occupationalHistory: newOccList, structuredAntecedents: mergeAntecedents(p.structuredAntecedents || [], basePaths), updatedAt: new Date().toISOString() };
    });

    onSavePatient(updatedPatients);
    setActiveEvaluationId(evalRecord.id);
    setActiveEvalMeta({ date: evalRecord.date, createdAt: evalRecord.createdAt, workerNotificationSigned: evalRecord.workerNotificationSigned });
    setCustomPathologyInput('');
    const savedForm = { ...formData, antecedents: evalRecord.antecedents, status: evalRecord.status as 'draft' | 'completed' };
    setFormData(savedForm);
    markClean(savedForm);
    const stamp = new Date().toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit', hour12: false });
    setLastSavedTimestamp(stamp);
    setPrintEvaluation(evalRecord);

    if (isDraft) {
      notify(`Ficha guardada como borrador (${stamp}). Podrá completarla más tarde.`, 'info');
    } else {
      notify(`Dictamen guardado: ${evalRecord.aptitude}. Revise la vista previa e imprima.`, 'success');
      setShowPreviewModal(true);
    }
  };

  // Eliminar una evaluación del historial
  const handleDeleteEvaluation = (record: OccupationalEvaluation) => {
    if (!selectedPatient) return;
    if (!window.confirm(`¿Eliminar la evaluación del ${record.date} (${record.companyName || 'sin empresa'})? No se puede deshacer.`)) return;
    onSavePatient(patients.map(p => (p.id === selectedPatient.id
      ? { ...p, occupationalHistory: (p.occupationalHistory || []).filter(e => e.id !== record.id) }
      : p)));
    if (activeEvaluationId === record.id) {
      const blank = emptyForm();
      setActiveEvaluationId(null);
      setActiveEvalMeta(null);
      setFormData(blank);
      markClean(blank);
    }
    notify('Evaluación eliminada.', 'info');
  };

  // Abrir Vista Previa antes de imprimir
  const handleOpenPrintPreview = (customEvaluation?: OccupationalEvaluation) => {
    const toPreview = customEvaluation || buildCurrentEvaluationObject(true);
    setPrintEvaluation(toPreview);
    setShowPreviewModal(true);
  };

  // Filtrado de lista de trabajadores registrados
  const filteredWorkersList = useMemo(() => {
    if (!workerListFilter.trim()) return patients;
    const term = workerListFilter.toLowerCase().trim();
    return patients.filter(p => 
      p.fullName.toLowerCase().includes(term) || 
      p.id.toLowerCase().includes(term)
    );
  }, [patients, workerListFilter]);

  // Detección de antecedentes crónicos previos del paciente para mostrar alerta
  const previousPatientSummary = useMemo(() => {
    if (!selectedPatient) return null;
    const pastPathologies: string[] = [];
    if (selectedPatient.structuredAntecedents) {
      selectedPatient.structuredAntecedents.forEach(a => { if (a.name) pastPathologies.push(a.name); });
    }
    const clinicalConsultsCount = selectedPatient.history?.length || 0;
    const occExamsCount = selectedPatient.occupationalHistory?.length || 0;
    return {
      hasPreviousRecords: pastPathologies.length > 0 || clinicalConsultsCount > 0 || occExamsCount > 0,
      pathologies: pastPathologies,
      clinicalConsultsCount,
      occExamsCount,
    };
  }, [selectedPatient]);

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-8 animate-in fade-in pb-32 text-slate-800">
      {/* MODAL DE VISTA PREVIA ANTES DE IMPRIMIR */}
      <OccupationalPreviewModal
        isOpen={showPreviewModal}
        onClose={() => setShowPreviewModal(false)}
        patient={selectedPatient}
        evaluation={printEvaluation}
      />

      {/* MODAL PARA IMPORTAR NÓMINA DE EXCEL (Requisito 5) */}
      <CompanyReportModal isOpen={showCompanyReport} onClose={() => setShowCompanyReport(false)} patients={patients} notify={notify} />
      <ExcelWorkerImportModal
        isOpen={showExcelImportModal}
        onClose={() => setShowExcelImportModal(false)}
        onImportWorkers={handleImportWorkersFromExcel}
        savedCompanies={savedCompanies}
        notify={notify}
      />

      {/* MODAL DE EMPRESAS GUARDADAS (Requisito 3) */}
      <CompanyPresetModal
        isOpen={showCompanyPresetModal}
        onClose={() => setShowCompanyPresetModal(false)}
        savedCompanies={savedCompanies}
        onSelectCompany={handleApplyCompanyPreset}
        onSaveCompanyList={handleSaveCompanyList}
        notify={notify}
      />

      {/* DRAWER DE EXPEDIENTE CLÍNICO ANTERIOR (Requisito 4) */}
      <WorkerClinicalHistoryDrawer
        isOpen={showHistoryDrawer}
        onClose={() => setShowHistoryDrawer(false)}
        patient={selectedPatient}
        onImportAntecedent={handleAddPathology}
        onImportMedication={med => setFormData(prev => ({
          ...prev,
          antecedents: {
            ...prev.antecedents,
            regularMedication: prev.antecedents.regularMedication ? `${prev.antecedents.regularMedication}, ${med}` : med,
          }
        }))}
        onImportStudies={std => setFormData(prev => ({
          ...prev,
          studies: {
            ...prev.studies,
            estudiosExtrasAportados: prev.studies.estudiosExtrasAportados ? `${prev.studies.estudiosExtrasAportados} | ${std}` : std,
          }
        }))}
        onImportAllPreviousData={handleImportAllFromPreviousConsults}
        notify={notify}
      />

      {/* MODAL PARA EDITAR DATOS PERSONALES DEL TRABAJADOR */}
      {showEditPatientModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in text-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Edit3 size={16} className="text-amber-600" /> Editar Datos Personales del Trabajador
              </h3>
              <button onClick={() => setShowEditPatientModal(false)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Cédula de Identidad (C.I.)</label>
                <input
                  type="text"
                  disabled
                  value={editingPatientData.id}
                  className="w-full bg-slate-100 border border-slate-300 p-2 rounded-lg font-mono font-bold text-slate-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  value={editingPatientData.fullName}
                  onChange={e => setEditingPatientData({ ...editingPatientData, fullName: e.target.value })}
                  className="w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fecha de Nacimiento</label>
                  <input
                    type="date"
                    value={editingPatientData.birthDate}
                    onChange={e => {
                      const autoAge = calculateAgeFromBirthDate(e.target.value);
                      setEditingPatientData({
                        ...editingPatientData,
                        birthDate: e.target.value,
                        age: autoAge ? String(autoAge) : editingPatientData.age,
                      });
                    }}
                    className="w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Edad Calculada</label>
                  <input
                    type="number"
                    value={editingPatientData.age}
                    onChange={e => setEditingPatientData({ ...editingPatientData, age: e.target.value })}
                    className="w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sexo</label>
                  <select
                    value={editingPatientData.gender}
                    onChange={e => setEditingPatientData({ ...editingPatientData, gender: e.target.value as any })}
                    className="w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="M">Masculino</option>
                    <option value="F">Femenino</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Teléfono</label>
                  <input
                    type="text"
                    value={editingPatientData.phone}
                    onChange={e => setEditingPatientData({ ...editingPatientData, phone: e.target.value })}
                    className="w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ciudad / Origen</label>
                <input
                  type="text"
                  value={editingPatientData.origin}
                  onChange={e => setEditingPatientData({ ...editingPatientData, origin: e.target.value })}
                  className="w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                onClick={() => setShowEditPatientModal(false)}
                className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold px-4 py-2 rounded-lg transition"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveEditPatient}
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 rounded-lg transition shadow"
              >
                Guardar Cambios
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CABECERA PRINCIPAL DEL MÓDULO LABORAL */}
      <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-xl mb-6 flex flex-wrap justify-between items-center gap-4 border border-slate-800">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-amber-500 text-slate-950 rounded-xl shadow font-black">
            <HardHat size={28} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-amber-500/20 text-amber-400 font-mono text-[11px] font-bold px-2.5 py-0.5 rounded border border-amber-500/30">
                MARCO LEGAL MTESS • IPS • LEY 5804/17
              </span>
              <span className="text-slate-400 text-xs hidden sm:inline">• Base de Datos Compartida por Cédula</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
              Evaluación Médica Laboral & Salud Ocupacional
            </h1>
            <p className="text-xs text-slate-400">
              {profile.name}{profile.license ? ` • Registro Profesional N° ${profile.license}` : ''} • Certificados de Aptitud Ocupacional
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* BOTÓN PARA IMPORTAR EXCEL (Requisito 5) */}
          <button
            onClick={() => setShowExcelImportModal(true)}
            className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition shadow-xs"
            title="Importar lista de funcionarios desde Excel"
          >
            <FileSpreadsheet size={16} /> Cargar Excel de Empresa
          </button>

          <button
            onClick={() => setShowCompanyReport(true)}
            className="bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-400 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition shadow-xs"
            title="Descargar en Excel los trabajadores evaluados de una empresa"
          >
            <Download size={16} /> Excel de evaluados por empresa
          </button>

          {/* BOTÓN DE EMPRESAS GUARDADAS (Requisito 3) */}
          <button
            onClick={() => setShowCompanyPresetModal(true)}
            className="bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition"
            title="Administrar o cargar empresas guardadas"
          >
            <Building2 size={16} /> Empresas Guardadas ({savedCompanies.length})
          </button>

          <button
            onClick={goBackToMenu}
            className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition border border-slate-700"
          >
            <ArrowLeft size={16} /> Menú Principal
          </button>
        </div>
      </div>

      {/* BARRA DE BÚSQUEDA Y TRABAJADOR ACTIVO */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs mb-6 flex flex-wrap justify-between items-center gap-4">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Buscar por C.I. (ej: 4500100)..."
              value={ciSearch}
              onChange={e => setCiSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSearchByCi(ciSearch); }}
              className="w-full border border-slate-300 pl-9 pr-3 py-2 rounded-lg text-xs outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <button
            onClick={() => handleSearchByCi(ciSearch)}
            className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 rounded-lg text-xs transition whitespace-nowrap"
          >
            Buscar por C.I.
          </button>
        </div>

        {/* TRABAJADOR ACTUALMENTE SELECCIONADO */}
        <div className="flex items-center gap-2 flex-wrap">
          {selectedPatient && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2.5">
              <UserCheck size={16} className="text-emerald-600" />
              <span>{selectedPatient.fullName} (C.I: {selectedPatient.id} • {ageText(selectedPatient)})</span>
              <button
                onClick={handleOpenEditPatientModal}
                className="text-emerald-700 hover:text-emerald-900 ml-1 p-0.5 rounded hover:bg-emerald-100 transition"
                title="Editar datos personales"
              >
                <Edit3 size={13} />
              </button>
            </div>
          )}

          <div className="flex bg-slate-100 p-1 rounded-lg">
            <button
              onClick={() => setActiveTab('admission')}
              className={`px-3 py-1.5 rounded text-xs font-bold transition ${activeTab === 'admission' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'}`}
            >
              Nómina & Admisión ({patients.length})
            </button>
            <button
              onClick={() => setActiveTab('evaluation')}
              className={`px-3 py-1.5 rounded text-xs font-bold transition flex items-center gap-1.5 ${activeTab === 'evaluation' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'}`}
            >
              <span>Ficha de Examen</span>
              {activeEvaluationId && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" title="Ficha en edición"></span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('registry')}
              className={`px-3 py-1.5 rounded text-xs font-bold transition ${activeTab === 'registry' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'}`}
            >
              Historial Laboral ({selectedPatient?.occupationalHistory?.length || 0})
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================================
          1. PESTAÑA: NÓMINA DE FUNCIONARIOS & ADMISIÓN RÁPIDA (CON EXCEL Y LISTA)
         ========================================================================= */}
      {activeTab === 'admission' && (
        <div className="grid md:grid-cols-12 gap-6">
          {/* COLUMNA IZQUIERDA: ALTA RÁPIDA MANUAL */}
          <div className="md:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <UserPlus className="text-amber-600" size={18} />
                <span>Alta Rápida Individual de Trabajador</span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Cédula de Identidad (C.I.) *</label>
                <input
                  type="text"
                  placeholder="Ej: 4500100"
                  value={quickWorkerData.id}
                  onChange={e => setQuickWorkerData({ ...quickWorkerData, id: e.target.value })}
                  className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre y Apellido Completo *</label>
                <input
                  type="text"
                  placeholder="Ej: Juan Carlos Pérez González"
                  value={quickWorkerData.fullName}
                  onChange={e => setQuickWorkerData({ ...quickWorkerData, fullName: e.target.value })}
                  className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fecha de Nacimiento</label>
                  <input
                    type="date"
                    value={quickWorkerData.birthDate}
                    onChange={e => handleBirthDateChange(e.target.value)}
                    className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Edad (Auto-calculada)</label>
                  <input
                    type="number"
                    placeholder="Años"
                    value={quickWorkerData.age}
                    onChange={e => setQuickWorkerData({ ...quickWorkerData, age: e.target.value })}
                    className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500 bg-slate-50 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sexo</label>
                  <select
                    value={quickWorkerData.gender}
                    onChange={e => setQuickWorkerData({ ...quickWorkerData, gender: e.target.value as any })}
                    className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="M">Masculino</option>
                    <option value="F">Femenino</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Teléfono</label>
                  <input
                    type="text"
                    placeholder="0981-..."
                    value={quickWorkerData.phone}
                    onChange={e => setQuickWorkerData({ ...quickWorkerData, phone: e.target.value })}
                    className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <button
                onClick={handleCreateWorker}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-xl transition flex items-center justify-center gap-2 mt-2 shadow"
              >
                <Plus size={16} /> Dar de Alta y Comenzar Examen
              </button>
            </div>
          </div>

          {/* COLUMNA DERECHA: NÓMINA GENERAL DE FUNCIONARIOS */}
          <div className="md:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col">
            <div className="flex flex-wrap justify-between items-center gap-3 border-b pb-3 mb-4">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <ClipboardList size={18} className="text-emerald-600" />
                  Nómina de Trabajadores Registrados ({filteredWorkersList.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Haga clic en cualquier trabajador para cargar o editar su ficha laboral
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowExcelImportModal(true)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition shadow-xs"
                >
                  <Upload size={14} /> Importar Excel
                </button>
              </div>
            </div>

            {/* BUSCADOR DENTRO DE LA LISTA */}
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" size={14} />
              <input
                type="text"
                placeholder="Filtrar por nombre o cédula..."
                value={workerListFilter}
                onChange={e => setWorkerListFilter(e.target.value)}
                className="w-full border border-slate-300 pl-8 pr-3 py-1.5 rounded-lg text-xs outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {/* TABLA DE FUNCIONARIOS */}
            <div className="border border-slate-200 rounded-xl overflow-hidden flex-1 max-h-[460px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="p-2.5">Cédula</th>
                    <th className="p-2.5">Trabajador</th>
                    <th className="p-2.5">Edad</th>
                    <th className="p-2.5">Estado Ficha</th>
                    <th className="p-2.5 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredWorkersList.map(worker => {
                    const hasOcc = worker.occupationalHistory && worker.occupationalHistory.length > 0;
                    const latestOcc = hasOcc ? worker.occupationalHistory![0] : null;
                    const isDraft = latestOcc?.status === 'draft';

                    return (
                      <tr 
                        key={worker.id}
                        className={`hover:bg-amber-50/30 transition ${selectedPatient?.id === worker.id ? 'bg-amber-50/60 font-semibold' : ''}`}
                      >
                        <td className="p-2.5 font-mono font-bold text-slate-900">{worker.id}</td>
                        <td className="p-2.5 font-medium text-slate-800">
                          <div>{worker.fullName}</div>
                          {latestOcc?.companyName && (
                            <span className="text-[10px] text-slate-400 block">{latestOcc.companyName}</span>
                          )}
                        </td>
                        <td className="p-2.5 text-slate-600">{patientAgeLabel(worker) ? `${patientAgeLabel(worker)}a` : '—'}</td>
                        <td className="p-2.5">
                          {!hasOcc ? (
                            <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-[10px] font-bold">
                              Sin Ficha
                            </span>
                          ) : isDraft ? (
                            <span className="bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 w-fit">
                              <Clock size={10} /> En Borrador
                            </span>
                          ) : (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              latestOcc?.aptitude === 'APTO' 
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : latestOcc?.aptitude === 'APTO CON RESTRICCIONES'
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-red-50 text-red-800 border-red-300'
                            }`}>
                              {latestOcc?.aptitude}
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            onClick={() => selectWorkerAndRestoreData(worker)}
                            className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition inline-flex items-center gap-1"
                          >
                            <span>{!hasOcc ? 'Evaluar' : isDraft ? 'Continuar borrador' : 'Nueva evaluación'}</span>
                            <ChevronRight size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          2. PESTAÑA: FICHA DE EXAMEN (LOS 5 BLOQUES NORMATIVOS MTESS / IPS)
         ========================================================================= */}
      {activeTab === 'evaluation' && (
        <div className="space-y-6">
          {/* ALERTA DE SELECCIÓN DE TRABAJADOR */}
          {!selectedPatient ? (
            <div className="bg-amber-50 border-2 border-dashed border-amber-300 p-8 rounded-2xl text-center">
              <AlertTriangle className="mx-auto text-amber-600 mb-2" size={32} />
              <h3 className="font-bold text-slate-800 text-sm">No hay trabajador seleccionado para evaluar</h3>
              <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto">
                Seleccione un trabajador de la nómina en la pestaña "Nómina & Admisión" o ingrese una cédula en el buscador superior.
              </p>
              <button
                onClick={() => setActiveTab('admission')}
                className="mt-4 bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 rounded-xl text-xs transition"
              >
                Ir a Nómina de Trabajadores
              </button>
            </div>
          ) : (
            <div>
              {/* BARRA FLOTANTE DE ACCIÓN RÁPIDA: GUARDAR BORRADOR / ESTADO / EDICIÓN (Resuelve Punto 1 y 2) */}
              <div className="bg-slate-950 text-white p-4 rounded-2xl shadow-lg border border-slate-800 flex flex-wrap justify-between items-center gap-3 sticky top-14 z-30 mb-6">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 bg-amber-500 text-slate-950 rounded-xl flex items-center justify-center font-black">
                    <HardHat size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-white">{selectedPatient.fullName}</span>
                      <span className="text-xs font-mono text-amber-400 bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30">
                        C.I: {selectedPatient.id}
                      </span>
                      <span className="text-xs text-slate-400">• {ageText(selectedPatient)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                      <span>{activeEvaluationId ? 'Editando Ficha ID #' + String(activeEvaluationId).slice(-4) : 'Nueva Ficha en Curso'}</span>
                      {lastSavedTimestamp && (
                        <span className="text-emerald-400 flex items-center gap-1 font-mono">
                          • <Check size={12} /> Guardado {lastSavedTimestamp}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* BOTONES DE ACCIÓN DE LA BARRA RÁPIDA */}
                <div className="flex items-center gap-2 flex-wrap">
                  {/* EXPEDIENTE CLÍNICO ANTERIOR (Requisito 4) */}
                  <button
                    onClick={() => setShowHistoryDrawer(true)}
                    className="bg-slate-800 hover:bg-slate-700 text-teal-300 border border-teal-500/30 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition"
                    title="Ver antecedentes clínicos o consultas previas"
                  >
                    <History size={15} /> Expediente Previo
                  </button>

                  {/* GUARDAR BORRADOR EN CUALQUIER MOMENTO (Requisito 1 y 2) */}
                  <button
                    onClick={() => handleSaveEvaluation(true)}
                    className="bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs"
                    title="Guarda los datos actuales como borrador para completarlos luego"
                  >
                    <Save size={15} /> Guardar Borrador
                  </button>

                  {/* VISTA PREVIA A4 */}
                  <button
                    onClick={() => handleOpenPrintPreview()}
                    className="bg-slate-700 hover:bg-slate-600 text-white font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition"
                  >
                    <Eye size={15} /> Vista Previa A4
                  </button>

                  {/* GUARDAR DICTAMEN FINAL */}
                  <button
                    onClick={() => handleSaveEvaluation(false)}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition shadow"
                  >
                    <CheckCircle2 size={15} /> Guardar Dictamen
                  </button>
                </div>
              </div>

              {/* BANNER INFORMATIVO SI EL PACIENTE TIENE REGISTROS CLÍNICOS PREVIOS (Requisito 4) */}
              {previousPatientSummary?.hasPreviousRecords && (
                <div className="bg-teal-50 border border-teal-300 rounded-xl p-3.5 mb-6 flex flex-wrap justify-between items-center gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-teal-600 text-white rounded-lg">
                      <History size={16} />
                    </div>
                    <div>
                      <span className="font-bold text-teal-900 text-xs block">
                        Registros Clínicos & Laborales Previos Detectados para C.I. {selectedPatient.id}
                      </span>
                      <span className="text-[11px] text-teal-700">
                        {previousPatientSummary.pathologies.length > 0 && `Patologías conocidas: ${previousPatientSummary.pathologies.join(', ')}. `}
                        {previousPatientSummary.clinicalConsultsCount > 0 && `${previousPatientSummary.clinicalConsultsCount} consultas clínicas previas.`}
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowHistoryDrawer(true)}
                      className="bg-teal-700 hover:bg-teal-800 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 transition"
                    >
                      <Eye size={13} /> Ver Expediente Completo
                    </button>
                  </div>
                </div>
              )}

              {/* FORMULARIO DE LOS 5 BLOQUES NORMATIVOS */}
              <div className="space-y-6">
                {/* -------------------------------------------------------------------------
                    BLOQUE 1: FICHA DE IDENTIFICACIÓN Y OCUPACIONAL (CON EMPRESAS GUARDADAS)
                   ------------------------------------------------------------------------- */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                  <div className="flex flex-wrap justify-between items-center border-b pb-3 gap-2">
                    <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                      <Building2 className="text-amber-600" size={18} />
                      <span>Bloque 1: Ficha de Identificación & Datos Ocupacionales</span>
                    </div>

                    {/* REQUISITO 3: BOTÓN DE EMPRESAS GUARDADAS Y AUTOLLENADO */}
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setShowCompanyPresetModal(true)}
                        className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                      >
                        <Building2 size={14} /> 🏢 Cargar Empresa Guardada
                      </button>
                      <button
                        onClick={handleSaveCurrentCompanyAsPreset}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                        title="Guardar estos datos de empresa para usarlos con un solo clic con futuros trabajadores"
                      >
                        <Bookmark size={14} /> 💾 Guardar esta Empresa
                      </button>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Razón Social / Empresa *</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg font-bold outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.companyName}
                        onChange={e => setFormData({ ...formData, companyName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">RUC de la Empresa *</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg font-mono font-bold outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.companyRuc}
                        onChange={e => setFormData({ ...formData, companyRuc: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Tipo de Examen Legal *</label>
                      <select
                        className="w-full border border-slate-300 p-2.5 rounded-lg font-bold outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.examType}
                        onChange={e => setFormData({ ...formData, examType: e.target.value as ExamType })}
                      >
                        <option value="Ingreso / Preempleo">Ingreso / Preempleo</option>
                        <option value="Periódico Anual">Periódico Anual</option>
                        <option value="Reubicación de Puesto">Reubicación de Puesto</option>
                        <option value="Egreso / Retiro">Egreso / Retiro</option>
                        <option value="Retorno post-incapacidad">Retorno post-incapacidad</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Puesto de Trabajo Específico *</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.jobPosition}
                        onChange={e => setFormData({ ...formData, jobPosition: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Antigüedad en el Puesto</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.seniority}
                        onChange={e => setFormData({ ...formData, seniority: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Horario / Turno Habitual</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.workShift}
                        onChange={e => setFormData({ ...formData, workShift: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Factores de Riesgo */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mt-2">
                    <label className="block font-bold text-slate-800 text-xs mb-2">
                      Exposición a Factores de Riesgo Ocupacional (Marcar los que aplican al puesto):
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                      {[
                        { key: 'fisicos', label: 'Físicos (Ruido/T°)' },
                        { key: 'quimicos', label: 'Químicos (Polvos/Gases)' },
                        { key: 'biologicos', label: 'Biológicos (Fluidos)' },
                        { key: 'ergonomicos', label: 'Ergonómicos (Cargas)' },
                        { key: 'psicosociales', label: 'Psicosociales' },
                      ].map(item => (
                        <label key={item.key} className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={(formData.riskFactors as any)[item.key]}
                            onChange={e => setFormData({
                              ...formData,
                              riskFactors: {
                                ...formData.riskFactors,
                                [item.key]: e.target.checked,
                              }
                            })}
                            className="rounded text-amber-600 focus:ring-amber-500 h-4 w-4"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="mt-3">
                      <input
                        type="text"
                        placeholder="Detalle o descripción de los factores de riesgo (ej: Bajas temperaturas en cámara y carga de cajas)..."
                        value={formData.riskFactors.observacionesRiesgo || ''}
                        onChange={e => setFormData({
                          ...formData,
                          riskFactors: {
                            ...formData.riskFactors,
                            observacionesRiesgo: e.target.value,
                          }
                        })}
                        className="w-full bg-white border border-slate-300 p-2 rounded-lg text-xs outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                </div>

                {/* -------------------------------------------------------------------------
                    BLOQUE 2: ANAMNESIS Y ANTECEDENTES (VARIAS PATOLOGÍAS DE BASE)
                   ------------------------------------------------------------------------- */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                  <div className="flex flex-wrap justify-between items-center border-b pb-3 gap-2">
                    <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                      <ShieldCheck className="text-amber-600" size={18} />
                      <span>Bloque 2: Anamnesis y Antecedentes Médicos Laborales</span>
                    </div>

                    {/* BOTÓN PARA REUTILIZAR EXPEDIENTE CLÍNICO (Requisito 4) */}
                    <button
                      onClick={() => setShowHistoryDrawer(true)}
                      className="text-teal-700 hover:text-teal-900 font-bold text-xs flex items-center gap-1.5"
                    >
                      <History size={14} /> Consultar tratamientos y patologías previas
                    </button>
                  </div>

                  {/* CARGA DE MÚLTIPLES ENFERMEDADES DE BASE */}
                  <div className="space-y-2">
                    <label className="block font-bold text-slate-800 text-xs">
                      Patologías Médicas de Base (Permite cargar múltiples: ej: Síndrome metabólico + HTA + Lupus):
                    </label>

                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {SUGGESTED_PATHOLOGIES.map((path, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleAddPathology(path)}
                          className="bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 border border-slate-200 text-[11px] px-2.5 py-1 rounded-md font-medium transition"
                        >
                          + {path}
                        </button>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Escribir otra patología de base y presionar Agregar..."
                        value={customPathologyInput}
                        onChange={e => setCustomPathologyInput(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') handleAddPathology(customPathologyInput); }}
                        onBlur={() => { if (customPathologyInput.trim()) handleAddPathology(customPathologyInput); }}
                        className="flex-1 border border-slate-300 p-2 rounded-lg text-xs outline-none focus:ring-2 focus:ring-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddPathology(customPathologyInput)}
                        className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 rounded-lg text-xs transition"
                      >
                        Agregar
                      </button>
                    </div>

                    {/* LISTA DE PATOLOGÍAS SELECCIONADAS */}
                    <div className="flex flex-wrap gap-2 pt-1 min-h-[32px]">
                      {formData.antecedents.basePathologies.length === 0 ? (
                        <span className="text-slate-400 italic text-xs">Sin enfermedades crónicas declaradas.</span>
                      ) : (
                        formData.antecedents.basePathologies.map((path, idx) => (
                          <span
                            key={idx}
                            className="bg-amber-50 text-amber-900 border border-amber-300 font-bold text-xs px-2.5 py-1 rounded-md flex items-center gap-1.5 shadow-2xs"
                          >
                            <Tag size={12} className="text-amber-600" />
                            {path}
                            <button
                              type="button"
                              onClick={() => handleRemovePathology(idx)}
                              className="text-amber-700 hover:text-red-600 ml-1"
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-4 text-xs pt-2">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Medicación Habitual y Dosis</label>
                      <input
                        type="text"
                        placeholder="Ej: Losartán 50mg diario, Metformina 850mg..."
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.antecedents.regularMedication}
                        onChange={e => setFormData({
                          ...formData,
                          antecedents: { ...formData.antecedents, regularMedication: e.target.value }
                        })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Antecedentes Quirúrgicos y Traumatológicos</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.antecedents.surgicalTrauma}
                        onChange={e => setFormData({
                          ...formData,
                          antecedents: { ...formData.antecedents, surgicalTrauma: e.target.value }
                        })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Accidentes de trabajo declarados</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.antecedents.declaredWorkAccidents}
                        onChange={e => setFormData({ ...formData, antecedents: { ...formData.antecedents, declaredWorkAccidents: e.target.value } })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Enfermedades profesionales declaradas</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.antecedents.declaredOccupationalDiseases}
                        onChange={e => setFormData({ ...formData, antecedents: { ...formData.antecedents, declaredOccupationalDiseases: e.target.value } })}
                      />
                    </div>
                  </div>
                </div>

                {/* -------------------------------------------------------------------------
                    BLOQUE 3: EXAMEN FÍSICO DIRIGIDO (MÉTODO POR EXCEPCIÓN)
                   ------------------------------------------------------------------------- */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                  <div className="flex flex-wrap justify-between items-center border-b pb-3 gap-2">
                    <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                      <FileCheck className="text-amber-600" size={18} />
                      <span>Bloque 3: Examen Físico Dirigido (Checklist Rápido por Excepción)</span>
                    </div>

                    <button
                      onClick={handleLoadAllNormal}
                      className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition shadow-2xs"
                    >
                      <Zap size={14} className="text-emerald-600" /> Cargar Todo Normal (1 Clic)
                    </button>
                  </div>

                  {/* Antropometría y Signos Vitales */}
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">PA Sistólica</label>
                      <input
                        type="text"
                        value={formData.vitals.bp_systolic}
                        onChange={e => setFormData({ ...formData, vitals: { ...formData.vitals, bp_systolic: e.target.value } })}
                        className="w-full bg-white border border-slate-300 p-2 rounded-lg font-bold outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">PA Diastólica</label>
                      <input
                        type="text"
                        value={formData.vitals.bp_diastolic}
                        onChange={e => setFormData({ ...formData, vitals: { ...formData.vitals, bp_diastolic: e.target.value } })}
                        className="w-full bg-white border border-slate-300 p-2 rounded-lg font-bold outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">FC (lpm)</label>
                      <input
                        type="text"
                        value={formData.vitals.pulse}
                        onChange={e => setFormData({ ...formData, vitals: { ...formData.vitals, pulse: e.target.value } })}
                        className="w-full bg-white border border-slate-300 p-2 rounded-lg font-bold outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Peso (kg)</label>
                      <input
                        type="text"
                        value={formData.vitals.weight}
                        onChange={e => setFormData({ ...formData, vitals: { ...formData.vitals, weight: e.target.value } })}
                        className="w-full bg-white border border-slate-300 p-2 rounded-lg outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Talla (cm)</label>
                      <input
                        type="text"
                        value={formData.vitals.height}
                        onChange={e => setFormData({ ...formData, vitals: { ...formData.vitals, height: e.target.value } })}
                        className="w-full bg-white border border-slate-300 p-2 rounded-lg outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">IMC (Auto)</label>
                      <div className="bg-slate-200 border border-slate-300 p-2 rounded-lg font-black text-center text-slate-900">
                        {bmiCalculated}
                      </div>
                    </div>
                  </div>

                  {/* Agudeza Visual Snellen */}
                  <div className="grid grid-cols-3 gap-4 text-xs bg-amber-50/40 p-4 rounded-xl border border-amber-200">
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Agudeza Visual Ojo Derecho (OD)</label>
                      <input
                        type="text"
                        value={formData.physicalExam.agudezaVisualOD}
                        onChange={e => setFormData({
                          ...formData,
                          physicalExam: { ...formData.physicalExam, agudezaVisualOD: e.target.value }
                        })}
                        className="w-full bg-white border border-slate-300 p-2 rounded-lg font-bold outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Agudeza Visual Ojo Izquierdo (OI)</label>
                      <input
                        type="text"
                        value={formData.physicalExam.agudezaVisualOI}
                        onChange={e => setFormData({
                          ...formData,
                          physicalExam: { ...formData.physicalExam, agudezaVisualOI: e.target.value }
                        })}
                        className="w-full bg-white border border-slate-300 p-2 rounded-lg font-bold outline-none"
                      />
                    </div>
                    <div className="flex items-center">
                      <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800 mt-4">
                        <input
                          type="checkbox"
                          checked={formData.physicalExam.conLentes}
                          onChange={e => setFormData({
                            ...formData,
                            physicalExam: { ...formData.physicalExam, conLentes: e.target.checked }
                          })}
                          className="rounded text-amber-600 h-4 w-4"
                        />
                        <span>Usa Lentes Correctores</span>
                      </label>
                    </div>
                  </div>

                  {/* Sistemas Corporales */}
                  <div className="grid md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Columna y Sistema Osteomuscular (Clave MTESS)</label>
                      <textarea
                        className="w-full border border-slate-300 p-2 rounded-lg h-16 outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.physicalExam.columnaOsteomuscular}
                        onChange={e => setFormData({
                          ...formData,
                          physicalExam: { ...formData.physicalExam, columnaOsteomuscular: e.target.value }
                        })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Aparato Cardiovascular</label>
                      <textarea
                        className="w-full border border-slate-300 p-2 rounded-lg h-16 outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.physicalExam.cardiovascular}
                        onChange={e => setFormData({
                          ...formData,
                          physicalExam: { ...formData.physicalExam, cardiovascular: e.target.value }
                        })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Aparato Respiratorio</label>
                      <textarea
                        className="w-full border border-slate-300 p-2 rounded-lg h-16 outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.physicalExam.respiratorio}
                        onChange={e => setFormData({
                          ...formData,
                          physicalExam: { ...formData.physicalExam, respiratorio: e.target.value }
                        })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Abdomen, Paredes y Hernias</label>
                      <textarea
                        className="w-full border border-slate-300 p-2 rounded-lg h-16 outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.physicalExam.abdomenParedes}
                        onChange={e => setFormData({
                          ...formData,
                          physicalExam: { ...formData.physicalExam, abdomenParedes: e.target.value }
                        })}
                      />
                    </div>
                    {([
                      ['cabezaCuello', 'Cabeza y Cuello'],
                      ['audicionOtoscopia', 'Audición / Otoscopia'],
                      ['extremidadesVarices', 'Extremidades y Várices'],
                      ['sistemaNervioso', 'Sistema Nervioso'],
                      ['pielFaneras', 'Piel y Faneras'],
                    ] as const).map(([key, label]) => (
                      <div key={key}>
                        <label className="block font-bold text-slate-700 mb-1">{label}</label>
                        <textarea
                          className="w-full border border-slate-300 p-2 rounded-lg h-16 outline-none focus:ring-2 focus:ring-amber-500"
                          value={formData.physicalExam[key] || ''}
                          onChange={e => setFormData({ ...formData, physicalExam: { ...formData.physicalExam, [key]: e.target.value } })}
                        />
                      </div>
                    ))}
                    <div className="md:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">Hallazgos patológicos / observaciones del examen</label>
                      <textarea
                        className="w-full border border-slate-300 p-2 rounded-lg h-16 outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.physicalExam.hallazgosPatologicos || ''}
                        onChange={e => setFormData({ ...formData, physicalExam: { ...formData.physicalExam, hallazgosPatologicos: e.target.value } })}
                      />
                    </div>
                  </div>
                </div>

                {/* -------------------------------------------------------------------------
                    BLOQUE 4: LABORATORIO Y ESTUDIOS AUXILIARES
                   ------------------------------------------------------------------------- */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                  <div className="flex flex-wrap justify-between items-center border-b pb-3 gap-2">
                    <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                      <FileText className="text-amber-600" size={18} />
                      <span>Bloque 4: Laboratorio y Estudios Auxiliares</span>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Hemograma Completo</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.studies.hemograma}
                        onChange={e => setFormData({ ...formData, studies: { ...formData.studies, hemograma: e.target.value } })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Perfil Lipídico (Colesterol/Triglicéridos)</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.studies.perfilLipidico}
                        onChange={e => setFormData({ ...formData, studies: { ...formData.studies, perfilLipidico: e.target.value } })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Orina Simple</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.studies.orinaSimple}
                        onChange={e => setFormData({ ...formData, studies: { ...formData.studies, orinaSimple: e.target.value } })}
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Electrocardiograma (ECG Conclusión)</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.studies.ecgResultado}
                        onChange={e => setFormData({ ...formData, studies: { ...formData.studies, ecgResultado: e.target.value } })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Evaluación Visual (Ishihara / Campimetría)</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500 font-bold"
                        value={formData.studies.evaluacionVisual}
                        onChange={e => setFormData({ ...formData, studies: { ...formData.studies, evaluacionVisual: e.target.value } })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Audiometría</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.studies.audiometria}
                        onChange={e => setFormData({ ...formData, studies: { ...formData.studies, audiometria: e.target.value } })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Espirometría</label>
                      <input
                        type="text"
                        className="w-full border border-slate-300 p-2.5 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.studies.espirometria}
                        onChange={e => setFormData({ ...formData, studies: { ...formData.studies, espirometria: e.target.value } })}
                      />
                    </div>
                  </div>

                  {/* PARÁMETRO EXTRA O ESTUDIOS EXTERNOS APORTADOS */}
                  <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-200 mt-2 space-y-1.5">
                    <label className="block font-bold text-amber-950 text-xs">
                      Parámetro Extra / Estudios Especiales Aportados (Ej: Resonancia magnética hernia discal L4, EMG, etc.):
                    </label>
                    <textarea
                      placeholder="Ej: El paciente aporta Resonancia Magnética de Columna Lumbosacra que informa hernia discal L4-L5 sin compromiso radicular agudo."
                      className="w-full bg-white border border-amber-300 p-2.5 rounded-lg text-xs outline-none focus:ring-2 focus:ring-amber-500 h-20 text-slate-800 font-medium"
                      value={formData.studies.estudiosExtrasAportados}
                      onChange={e => setFormData({
                        ...formData,
                        studies: { ...formData.studies, estudiosExtrasAportados: e.target.value }
                      })}
                    />
                  </div>
                </div>

                {/* -------------------------------------------------------------------------
                    BLOQUE 5: DICTAMEN DE APTITUD Y CIERRE LEGAL (CON BOTÓN DE GUARDAR Y PDF)
                   ------------------------------------------------------------------------- */}
                <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-xl space-y-5 border border-slate-800">
                  <div className="border-b border-slate-800 pb-3 flex justify-between items-center">
                    <div className="flex items-center gap-2 font-bold text-amber-400 text-base">
                      <ShieldCheck size={20} />
                      <span>Bloque 5: Dictamen de Aptitud Laboral & Cierre Legal Normativo</span>
                    </div>
                  </div>

                  {/* Botones de Dictamen */}
                  <div>
                    <label className="block font-bold text-slate-300 text-xs mb-2">
                      Conclusión Legal Estandarizada:
                    </label>
                    <div className="grid sm:grid-cols-3 gap-3">
                      {[
                        { status: 'APTO', desc: 'Sin restricciones para el puesto', color: 'emerald' },
                        { status: 'APTO CON RESTRICCIONES', desc: 'Especificar limitación temporal o permanente', color: 'amber' },
                        { status: 'NO APTO', desc: 'No reúne condiciones para la tarea', color: 'red' },
                      ].map(item => (
                        <button
                          key={item.status}
                          type="button"
                          onClick={() => setFormData({ ...formData, aptitude: item.status as AptitudeStatus })}
                          className={`p-3.5 rounded-xl border text-left transition ${
                            formData.aptitude === item.status
                              ? item.color === 'emerald'
                                ? 'bg-emerald-600 border-emerald-400 text-white shadow-lg'
                                : item.color === 'amber'
                                  ? 'bg-amber-500 border-amber-300 text-slate-950 font-black shadow-lg'
                                  : 'bg-red-600 border-red-400 text-white shadow-lg'
                              : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <div className="font-extrabold text-sm">{item.status}</div>
                          <div className="text-[11px] opacity-80 mt-0.5">{item.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Campo de restricciones si es APTO CON RESTRICCIONES */}
                  {formData.aptitude === 'APTO CON RESTRICCIONES' && (
                    <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-xl text-xs space-y-1">
                      <label className="block font-bold text-amber-400">Detalle de Restricción (Temporal o Permanente):</label>
                      <input
                        type="text"
                        placeholder="Ej: No realizar levantamiento manual de cargas > 15 kg de forma continua. Faja lumbar obligatoria."
                        className="w-full bg-slate-800 border border-slate-700 p-2.5 rounded-lg text-white font-bold outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.restrictionsDetail}
                        onChange={e => setFormData({ ...formData, restrictionsDetail: e.target.value })}
                      />
                    </div>
                  )}

                  <div className="grid md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-bold text-slate-300 mb-1">Recomendaciones para el Empleador</label>
                      <textarea
                        className="w-full bg-slate-800 border border-slate-700 p-2.5 rounded-lg h-20 text-white outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.employerRecommendations}
                        onChange={e => setFormData({ ...formData, employerRecommendations: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-300 mb-1">Recomendaciones para el Trabajador</label>
                      <textarea
                        className="w-full bg-slate-800 border border-slate-700 p-2.5 rounded-lg h-20 text-white outline-none focus:ring-2 focus:ring-amber-500"
                        value={formData.workerRecommendations}
                        onChange={e => setFormData({ ...formData, workerRecommendations: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* BOTONES FINALES DE IMPRESIÓN, BORRADOR Y GUARDADO */}
                  <div className="mt-5 pt-4 border-t border-slate-800 flex flex-wrap justify-between items-center gap-3 text-xs">
                    <span className="text-slate-400">
                      Incluye firma del médico ({profile.name}) y constancia de notificación del trabajador.
                    </span>
                    <div className="flex gap-2.5">
                      <button
                        onClick={() => handleSaveEvaluation(true)}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-1.5"
                      >
                        <Save size={16} /> Guardar Borrador
                      </button>
                      <button
                        onClick={() => handleOpenPrintPreview()}
                        className="bg-slate-700 hover:bg-slate-600 text-white font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 transition"
                      >
                        <Eye size={16} /> Ver Vista Previa A4
                      </button>
                      <button
                        onClick={() => handleSaveEvaluation(false)}
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-5 py-2.5 rounded-xl flex items-center gap-1.5 transition shadow"
                      >
                        <CheckCircle2 size={16} /> Guardar Dictamen
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          3. PESTAÑA: HISTORIAL LABORAL DEL TRABAJADOR
         ========================================================================= */}
      {activeTab === 'registry' && selectedPatient && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex flex-wrap justify-between items-center mb-4 border-b pb-3 gap-2">
            <div>
              <h3 className="font-bold text-base text-slate-900">
                Historial de Evaluaciones Ocupacionales de {selectedPatient.fullName}
              </h3>
              <p className="text-xs text-slate-500">
                C.I. N°: {selectedPatient.id} • {ageText(selectedPatient)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleStartNewBlankEvaluation(selectedPatient)}
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 transition"
              >
                <Plus size={14} /> Nueva Evaluación Anual
              </button>
              <span className="bg-slate-100 font-bold px-3 py-1 rounded-full text-xs text-slate-700">
                {selectedPatient.occupationalHistory?.length || 0} exámenes
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {(!selectedPatient.occupationalHistory || selectedPatient.occupationalHistory.length === 0) ? (
              <div className="p-12 text-center text-slate-400 text-xs border-2 border-dashed rounded-xl">
                No hay evaluaciones laborales registradas para este trabajador. Haga clic en "Ficha de Examen" para cargar la primera.
              </div>
            ) : (
              selectedPatient.occupationalHistory.map(record => (
                <div key={record.id} className="border border-slate-200 rounded-xl p-4 hover:border-amber-500 transition bg-slate-50/50">
                  <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                    <div>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="bg-slate-900 text-white text-xs font-mono font-bold px-2 py-0.5 rounded">
                          {record.date}
                        </span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                          record.aptitude === 'APTO'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : record.aptitude === 'APTO CON RESTRICCIONES'
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-red-50 text-red-800 border-red-300'
                        }`}>
                          {record.aptitude || 'Sin dictamen'}
                        </span>
                        <span className="text-xs font-bold text-slate-700">
                          {record.examType}
                        </span>
                        {record.status === 'draft' && (
                          <span className="bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                            <Clock size={10} /> Borrador en progreso
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        {record.companyName} — {record.jobPosition}
                      </h4>
                      {record.antecedents?.basePathologies && record.antecedents.basePathologies.length > 0 && (
                        <div className="text-[11px] text-slate-600 mt-1">
                          <strong>Patologías de base:</strong> {record.antecedents.basePathologies.join(' + ')}
                        </div>
                      )}
                      {record.studies?.estudiosExtrasAportados && (
                        <div className="text-[11px] text-blue-800 mt-0.5">
                          <strong>Estudios extras:</strong> {record.studies.estudiosExtrasAportados}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {/* BOTÓN PARA CARGAR EN FORMULARIO Y EDITAR (Requisito 2) */}
                      <button
                        onClick={() => {
                          loadEvaluationIntoForm(record);
                          notify('Ficha cargada en el formulario para editar o completar.', 'info');
                        }}
                        className="bg-amber-500 hover:bg-amber-600 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                      >
                        <Edit3 size={13} /> Editar Ficha
                      </button>

                      <button
                        onClick={() => handleOpenPrintPreview(record)}
                        className="bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                      >
                        <Eye size={13} /> Vista Previa A4
                      </button>

                      <button
                        onClick={() => handleDeleteEvaluation(record)}
                        className="bg-white hover:bg-red-50 text-red-600 border border-red-200 px-2.5 py-1.5 rounded-lg text-xs font-bold transition"
                        title="Eliminar esta evaluación"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>

                  {record.restrictionsDetail && (
                    <p className="text-xs text-amber-800 bg-amber-50 p-2 rounded mt-2 border border-amber-200">
                      <strong>Restricciones:</strong> {record.restrictionsDetail}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

    </div>
  );
};
