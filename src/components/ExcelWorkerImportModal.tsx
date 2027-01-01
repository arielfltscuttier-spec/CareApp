import React, { useState } from 'react';
import { Upload, FileSpreadsheet, X, Check, AlertCircle, Users, Download, Copy, RefreshCw } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Patient, calculateAgeFromBirthDate } from '../types/clinical';
import { CompanyPreset } from '../types/occupational';

interface ExcelWorkerImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportWorkers: (newWorkers: Patient[], companyData?: { companyName: string; companyRuc: string }) => void;
  savedCompanies: CompanyPreset[];
  notify: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

interface ParsedWorker {
  id: string;
  fullName: string;
  birthDate?: string;
  age?: string;
  gender: 'M' | 'F';
  jobPosition?: string;
  phone?: string;
  origin?: string;
  valid: boolean;
  error?: string;
}

/** Texto de un CSV: UTF-8 o, si no lo es, el de Excel en Windows (así no se rompen las tildes). */
function csvText(data: ArrayBuffer): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { return new TextDecoder('windows-1252').decode(data); }
}

export const ExcelWorkerImportModal: React.FC<ExcelWorkerImportModalProps> = ({
  isOpen,
  onClose,
  onImportWorkers,
  savedCompanies,
  notify,
}) => {
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [parsedList, setParsedList] = useState<ParsedWorker[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [pasteText, setPasteText] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'file' | 'paste'>('file');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  if (!isOpen) return null;

  // Descargar plantilla de Excel oficial para entregar a la empresa
  const handleDownloadTemplate = () => {
    const wsData = [
      ['CEDULA', 'NOMBRE_COMPLETO', 'FECHA_NACIMIENTO', 'PUESTO_TRABAJO', 'SEXO', 'TELEFONO', 'CIUDAD'],
      ['4500100', 'Juan Pérez González', '15/05/1990', 'Operario de Producción', 'M', '0971-123456', 'Ciudad del Este'],
      ['3800200', 'María Elena Benítez', '22/11/1985', 'Supervisora de Calidad', 'F', '0983-654321', 'Hernandarias'],
      ['5120300', 'Carlos Ramón Duarte', '04/02/1998', 'Chofer de Logística', 'M', '0973-778899', 'Presidente Franco'],
    ];

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Nomina_Funcionarios');
    XLSX.writeFile(wb, 'Plantilla_Nomina_Medicina_Laboral.xlsx');
    notify('Plantilla de Excel descargada. Entréguela a la empresa para que cargue sus funcionarios.', 'success');
  };

  // Normalizar encabezados de columna
  const normalizeKey = (key: string): string => {
    return key
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  };

  // Procesar filas sin importar el formato exacto de las columnas
  const processRows = (rows: any[]): ParsedWorker[] => {
    if (!rows || rows.length === 0) return [];

    return rows.map((row) => {
      // Normalizar claves del objeto fila
      const normalizedRow: { [key: string]: any } = {};
      Object.keys(row).forEach(k => {
        normalizedRow[normalizeKey(k)] = row[k];
      });

      // Buscar Cédula
      let rawId = normalizedRow['cedula'] || normalizedRow['ci'] || normalizedRow['documento'] || 
                  normalizedRow['nrocedula'] || normalizedRow['id'] || normalizedRow['nrocid'] || '';
      
      // Si la cédula viene como número
      if (typeof rawId === 'number') rawId = String(rawId);
      const cleanId = String(rawId).replace(/[^0-9A-Za-z-]/g, '').trim();

      // Buscar Nombre
      let rawName = normalizedRow['nombrecompleto'] || normalizedRow['nombre'] || normalizedRow['nombres'] || 
                    normalizedRow['funcionario'] || normalizedRow['trabajador'] || normalizedRow['empleado'] || 
                    normalizedRow['apellido'] || normalizedRow['nombresyapellidos'] || '';
      if (normalizedRow['apellido'] && normalizedRow['nombre'] && normalizedRow['apellido'] !== normalizedRow['nombre']) {
        rawName = `${normalizedRow['nombre']} ${normalizedRow['apellido']}`;
      }
      const cleanName = String(rawName).trim();

      // Buscar Fecha de Nacimiento o Edad
      let rawBirth = normalizedRow['fechanacimiento'] || normalizedRow['fechadenacimiento'] || normalizedRow['fecnac'] || normalizedRow['nacimiento'] || 
                     normalizedRow['fnacimiento'] || normalizedRow['fechanac'] || '';
      let calculatedAge = '';
      let cleanBirth = '';

      if (rawBirth) {
        // Manejar fechas de Excel numéricas o strings
        if (typeof rawBirth === 'number') {
          try {
            const dateObj = XLSX.SSF.parse_date_code(rawBirth);
            cleanBirth = `${dateObj.y}-${String(dateObj.m).padStart(2, '0')}-${String(dateObj.d).padStart(2, '0')}`;
          } catch {
            cleanBirth = '';
          }
        } else {
          const strBirth = String(rawBirth).trim();
          // Convertir DD/MM/AAAA a AAAA-MM-DD si viene en formato latino
          const ddmmyyyy = strBirth.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
          if (ddmmyyyy) {
            cleanBirth = `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
          } else if (strBirth.match(/^\d{4}-\d{2}-\d{2}$/)) {
            cleanBirth = strBirth;
          }
        }
      }

      if (cleanBirth) {
        const autoAge = calculateAgeFromBirthDate(cleanBirth);
        if (autoAge) calculatedAge = String(autoAge);
      }

      // Si no hay fecha pero hay columna edad
      if (!calculatedAge) {
        const rawAge = normalizedRow['edad'] || normalizedRow['age'] || '';
        if (rawAge) calculatedAge = String(rawAge).replace(/[^0-9]/g, '');
      }

      // Buscar Sexo / Género
      const rawGender = String(normalizedRow['sexo'] || normalizedRow['genero'] || 'M').toUpperCase();
      const cleanGender: 'M' | 'F' = rawGender.startsWith('F') ? 'F' : 'M';

      // Puesto de trabajo
      const cleanPosition = String(normalizedRow['puestotrabajo'] || normalizedRow['puesto'] || 
                                   normalizedRow['cargo'] || normalizedRow['funcion'] || normalizedRow['area'] || '').trim();

      // Teléfono
      const cleanPhone = String(normalizedRow['telefono'] || normalizedRow['celular'] || normalizedRow['tel'] || '').trim();

      // Ciudad / Origen
      const cleanOrigin = String(normalizedRow['ciudad'] || normalizedRow['origen'] || normalizedRow['domicilio'] || '').trim();

      const valid = Boolean(cleanId && cleanName);
      const error = !cleanId ? 'Sin C.I.' : !cleanName ? 'Sin Nombre' : undefined;

      return {
        id: cleanId,
        fullName: cleanName,
        birthDate: cleanBirth,
        age: calculatedAge || '',
        gender: cleanGender,
        jobPosition: cleanPosition,
        phone: cleanPhone,
        origin: cleanOrigin,
        valid,
        error,
      };
    });
  };

  // Leer archivo Excel (.xlsx, .xls, .csv)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        // Sin cellDates: una fecha de Excel llega como número y processRows la convierte sin correrse de día.
        // raw: en un CSV la fecha queda como está escrita (05/03 es 5 de marzo) y la cédula conserva los ceros.
        const data = evt.target?.result as ArrayBuffer;
        const workbook = /\.csv$/i.test(file.name)
          ? XLSX.read(csvText(data), { type: 'string', raw: true })
          : XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const jsonRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

        const processed = processRows(jsonRows);
        setParsedList(processed);
        setIsLoading(false);

        const validCount = processed.filter(p => p.valid).length;
        if (validCount > 0) {
          notify(`Excel leído correctamente: ${validCount} funcionarios detectados.`, 'success');
        } else {
          notify('El archivo no contiene filas válidas con Cédula y Nombre.', 'error');
        }
      } catch (err: any) {
        setIsLoading(false);
        console.error('Error al procesar Excel:', err);
        notify('Error al procesar el archivo Excel. Verifique el formato.', 'error');
      }
    };

    reader.readAsArrayBuffer(file);
  };

  // Procesar texto pegado desde portapapeles (Copiar/Pegar de celdas de Excel)
  const handleParsePastedText = () => {
    if (!pasteText.trim()) return notify('Pegue los datos copiados desde Excel en el cuadro.', 'error');

    const lines = pasteText.trim().split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length === 0) return;

    // Detectar si la primera línea es cabecera
    const firstLine = lines[0].toLowerCase();
    const hasHeader = firstLine.includes('cedula') || firstLine.includes('ci') || 
                      firstLine.includes('nombre') || firstLine.includes('funcionario');

    const dataLines = hasHeader ? lines.slice(1) : lines;

    const parsed: ParsedWorker[] = dataLines.map((line) => {
      // Separar por tabulaciones (copiado directo de Excel) o punto y coma
      const parts = line.includes('\t') ? line.split('\t') : line.split(/[;,]/);
      const cleanParts = parts.map(p => p.trim());

      const rawId = cleanParts[0]?.replace(/[^0-9A-Za-z-]/g, '') || '';
      const rawName = cleanParts[1] || '';
      const rawBirthOrAge = cleanParts[2] || '';
      const rawPosition = cleanParts[3] || '';
      const rawGender = (cleanParts[4] || 'M').toUpperCase().startsWith('F') ? 'F' : 'M';
      const rawPhone = cleanParts[5] || '';

      let age = '';
      let birthDate = '';
      if (rawBirthOrAge.includes('/') || rawBirthOrAge.includes('-')) {
        const ddmmyyyy = rawBirthOrAge.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
        if (ddmmyyyy) {
          birthDate = `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
          const calc = calculateAgeFromBirthDate(birthDate);
          if (calc) age = String(calc);
        }
      } else if (rawBirthOrAge.match(/^\d+$/)) {
        age = rawBirthOrAge;
      }

      return {
        id: rawId,
        fullName: rawName,
        birthDate,
        age,
        gender: rawGender as 'M' | 'F',
        jobPosition: rawPosition,
        phone: rawPhone,
        origin: '',
        valid: Boolean(rawId && rawName),
        error: !rawId ? 'Sin C.I.' : !rawName ? 'Sin Nombre' : undefined,
      };
    });

    setParsedList(parsed);
    const validCount = parsed.filter(p => p.valid).length;
    notify(`${validCount} funcionarios detectados desde el texto copiado.`, 'success');
  };

  // Confirmar importación
  const handleConfirmImport = () => {
    const validWorkers = parsedList.filter(p => p.valid);
    if (validWorkers.length === 0) {
      return notify('No hay trabajadores válidos para importar.', 'error');
    }

    // Datos de la empresa seleccionada si aplica
    const targetCompany = savedCompanies.find(c => c.id === selectedCompanyId);
    const companyPayload = targetCompany 
      ? { companyName: targetCompany.name, companyRuc: targetCompany.ruc } 
      : undefined;

    const newPatientsToCreate: Patient[] = validWorkers.map(w => ({
      id: w.id,
      fullName: w.fullName,
      gender: w.gender,
      birthDate: w.birthDate || undefined,
      age: w.age || '',
      phone: w.phone || '',
      origin: w.origin || '',
      allergies: '',
      antecedents: '',
      structuredAntecedents: [],
      history: [],
      occupationalHistory: [],
    }));

    onImportWorkers(newPatientsToCreate, companyPayload);
    notify(`¡Éxito! ${newPatientsToCreate.length} funcionarios importados a la base de datos.`, 'success');
    onClose();
  };

  const validWorkersCount = parsedList.filter(p => p.valid).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* ENCABEZADO */}
        <div className="bg-slate-900 text-white p-5 flex justify-between items-center border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500 text-slate-950 rounded-xl font-black">
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                Carga Masiva de Nómina de Funcionarios (Excel / Planilla)
              </h3>
              <p className="text-xs text-slate-400">
                Importe listas de 20, 50 o más trabajadores para solo tener que cargar el examen físico
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition"
          >
            <X size={20} />
          </button>
        </div>

        {/* CUERPO DEL MODAL */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5 text-slate-800 text-xs">
          {/* BARRA DE ASOCIACIÓN DE EMPRESA Y DESCARGA DE PLANTILLA */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[260px]">
              <label className="font-bold text-slate-700 whitespace-nowrap">Asignar a Empresa:</label>
              <select
                value={selectedCompanyId}
                onChange={e => setSelectedCompanyId(e.target.value)}
                className="w-full bg-white border border-slate-300 p-2 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-amber-500 outline-none"
              >
                <option value="">-- Sin empresa fija (o seleccionar después) --</option>
                {savedCompanies.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} (RUC: {c.ruc})
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleDownloadTemplate}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition text-xs shadow-xs"
            >
              <Download size={14} /> Descargar Plantilla Excel (.xlsx)
            </button>
          </div>

          {/* TABS: SUBIR ARCHIVO EXCEL O PEGAR DIRECTO */}
          <div className="flex border-b border-slate-200">
            <button
              onClick={() => setActiveTab('file')}
              className={`pb-2.5 px-4 font-bold border-b-2 text-xs transition flex items-center gap-2 ${
                activeTab === 'file'
                  ? 'border-emerald-600 text-emerald-800'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Upload size={14} /> Subir Archivo Excel / CSV (.xlsx, .xls, .csv)
            </button>
            <button
              onClick={() => setActiveTab('paste')}
              className={`pb-2.5 px-4 font-bold border-b-2 text-xs transition flex items-center gap-2 ${
                activeTab === 'paste'
                  ? 'border-emerald-600 text-emerald-800'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Copy size={14} /> Copiar y Pegar Celdas desde Excel
            </button>
          </div>

          {/* TAB 1: SUBIR ARCHIVO */}
          {activeTab === 'file' && (
            <div className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-8 text-center bg-slate-50/50 transition">
              <input
                type="file"
                id="excel-file-input"
                accept=".xlsx, .xls, .csv"
                onChange={handleFileUpload}
                className="hidden"
              />
              <label 
                htmlFor="excel-file-input" 
                className="cursor-pointer flex flex-col items-center justify-center space-y-3"
              >
                <div className="h-14 w-14 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center shadow-xs">
                  <Upload size={28} />
                </div>
                <div>
                  <span className="font-bold text-slate-800 text-sm block">
                    {fileName ? fileName : 'Haga clic para seleccionar el archivo Excel (.xlsx o .csv)'}
                  </span>
                  <span className="text-slate-500 text-xs">
                    Reconoce automáticamente columnas de Cédula, Nombre, Fecha de Nacimiento/Edad, Cargo y Sexo
                  </span>
                </div>
                <div className="bg-emerald-600 text-white font-bold px-4 py-2 rounded-lg text-xs hover:bg-emerald-700 transition">
                  {fileName ? 'Cambiar archivo' : 'Examinar mi Computadora'}
                </div>
              </label>
            </div>
          )}

          {/* TAB 2: PEGAR CELDAS */}
          {activeTab === 'paste' && (
            <div className="space-y-3">
              <p className="text-slate-600">
                Seleccione las celdas en su planilla Excel (Cédula, Nombre, Fecha de Nacimiento/Edad, Cargo), presione <strong>Ctrl + C</strong> y péguelas aquí:
              </p>
              <textarea
                value={pasteText}
                onChange={e => setPasteText(e.target.value)}
                placeholder="Ejemplo:&#10;4500100	Juan Pérez	15/05/1990	Operario	M&#10;3800200	María Benítez	22/11/1985	Supervisora	F"
                className="w-full font-mono text-xs border border-slate-300 p-3 rounded-xl h-32 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
              <div className="flex justify-end">
                <button
                  onClick={handleParsePastedText}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-lg transition flex items-center gap-1.5"
                >
                  <RefreshCw size={14} /> Procesar Texto Pegado
                </button>
              </div>
            </div>
          )}

          {/* VISTA PREVIA DE TRABAJADORES LEÍDOS */}
          {parsedList.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <Users size={16} className="text-emerald-600" />
                  Trabajadores Identificados ({validWorkersCount} válidos de {parsedList.length})
                </span>
                <span className="text-slate-500">
                  Revise los datos antes de guardarlos en la base de datos
                </span>
              </div>

              <div className="border border-slate-200 rounded-xl max-h-56 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">Estado</th>
                      <th className="p-2.5">Cédula (C.I.)</th>
                      <th className="p-2.5">Nombre Completo</th>
                      <th className="p-2.5">Fec. Nac / Edad</th>
                      <th className="p-2.5">Sexo</th>
                      <th className="p-2.5">Puesto / Cargo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedList.map((worker, index) => (
                      <tr key={`${worker.id}-${index}`} className={worker.valid ? 'hover:bg-slate-50' : 'bg-red-50/50'}>
                        <td className="p-2.5">
                          {worker.valid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded text-[10px]">
                              <Check size={11} /> Correcto
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-700 font-bold bg-red-100 px-2 py-0.5 rounded text-[10px]">
                              <AlertCircle size={11} /> {worker.error}
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 font-mono font-bold text-slate-900">{worker.id || '--'}</td>
                        <td className="p-2.5 font-medium text-slate-800">{worker.fullName || '--'}</td>
                        <td className="p-2.5 text-slate-600">
                          {worker.birthDate ? `${worker.birthDate} (${worker.age}a)` : (worker.age ? `${worker.age} años` : 'edad s/d')}
                        </td>
                        <td className="p-2.5 text-slate-600">{worker.gender}</td>
                        <td className="p-2.5 text-slate-600">{worker.jobPosition || 'Operario'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* PIE DEL MODAL CON BOTÓN DE IMPORTACIÓN */}
        <div className="bg-slate-50 border-t border-slate-200 p-4 flex justify-between items-center">
          <div className="text-slate-500 text-xs">
            {validWorkersCount > 0 
              ? `Listos para importar ${validWorkersCount} funcionarios. Podrá evaluarlos uno por uno en 1 clic.`
              : 'Seleccione un archivo o pegue las celdas para continuar.'}
          </div>

          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold px-4 py-2.5 rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              onClick={handleConfirmImport}
              disabled={validWorkersCount === 0 || isLoading}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold px-5 py-2.5 rounded-xl transition flex items-center gap-2 shadow"
            >
              <Check size={16} /> Importar {validWorkersCount} Funcionarios
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
