import React, { useState } from 'react';
import { Building2, X, Plus, Trash2, Check, ShieldAlert } from 'lucide-react';
import { CompanyPreset } from '../types/occupational';

interface CompanyPresetModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedCompanies: CompanyPreset[];
  onSelectCompany: (company: CompanyPreset) => void;
  onSaveCompanyList: (companies: CompanyPreset[]) => void;
  notify: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

export const CompanyPresetModal: React.FC<CompanyPresetModalProps> = ({
  isOpen,
  onClose,
  savedCompanies,
  onSelectCompany,
  onSaveCompanyList,
  notify,
}) => {
  const [newCompany, setNewCompany] = useState<CompanyPreset>({
    id: '',
    name: '',
    ruc: '',
    workShift: '07:00 a 15:00 hs',
    commonPositions: ['Operario de Producción', 'Logística y Depósito'],
    riskFactors: {
      fisicos: true,
      quimicos: false,
      biologicos: false,
      ergonomicos: true,
      psicosociales: false,
      observacionesRiesgo: 'Manipulación de cargas y turnos diurnos.',
    },
  });

  const [positionsInput, setPositionsInput] = useState('Operario de Producción, Logística, Chofer');

  if (!isOpen) return null;

  const handleAddCompany = () => {
    if (!newCompany.name.trim() || !newCompany.ruc.trim()) {
      return notify('El nombre de la empresa y el RUC son obligatorios.', 'error');
    }

    const posArray = positionsInput.split(',').map(p => p.trim()).filter(Boolean);
    const toSave: CompanyPreset = {
      ...newCompany,
      id: Date.now().toString(),
      name: newCompany.name.trim(),
      ruc: newCompany.ruc.trim(),
      commonPositions: posArray,
    };

    const updated = [...savedCompanies, toSave];
    onSaveCompanyList(updated);
    notify(`Empresa "${toSave.name}" guardada en la lista rápida.`, 'success');
    setNewCompany({
      id: '',
      name: '',
      ruc: '',
      workShift: '07:00 a 15:00 hs',
      commonPositions: [],
      riskFactors: {
        fisicos: false,
        quimicos: false,
        biologicos: false,
        ergonomicos: true,
        psicosociales: false,
      },
    });
  };

  const handleDeleteCompany = (id: string) => {
    const updated = savedCompanies.filter(c => c.id !== id);
    onSaveCompanyList(updated);
    notify('Empresa eliminada de la lista.', 'info');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden text-slate-800 text-xs">
        {/* ENCABEZADO */}
        <div className="bg-slate-900 text-white p-5 flex justify-between items-center border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-slate-950 rounded-xl font-black">
              <Building2 size={22} />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                Empresas Guardadas & Carga Rápida Automática
              </h3>
              <p className="text-xs text-slate-400">
                Seleccione una empresa para autocompletar RUC, horarios y factores de riesgo en 1 clic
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

        {/* CONTENIDO */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* LISTA DE EMPRESAS GUARDADAS */}
          <div>
            <h4 className="font-bold text-slate-900 text-sm mb-3">
              Empresas Disponibles ({savedCompanies.length})
            </h4>

            <div className="space-y-2.5">
              {savedCompanies.map(comp => (
                <div 
                  key={comp.id} 
                  className="border border-slate-200 rounded-xl p-3.5 hover:border-amber-500 hover:bg-amber-50/20 transition flex justify-between items-center gap-3"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">{comp.name}</span>
                      <span className="bg-slate-100 text-slate-700 font-mono text-[11px] px-2 py-0.5 rounded font-bold">
                        RUC: {comp.ruc}
                      </span>
                    </div>
                    <div className="text-slate-500 text-xs mt-1">
                      <span>Horario habitual: {comp.workShift}</span>
                      {comp.riskFactors?.observacionesRiesgo && (
                        <span className="block text-slate-600 mt-0.5">
                          Riesgos típicos: {comp.riskFactors.observacionesRiesgo}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        onSelectCompany(comp);
                        onClose();
                      }}
                      className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 shadow-xs"
                    >
                      <Check size={14} /> Cargar en Ficha
                    </button>
                    <button
                      onClick={() => handleDeleteCompany(comp.id)}
                      className="text-red-500 hover:text-red-700 p-1.5 rounded hover:bg-red-50 transition"
                      title="Eliminar"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* AGREGAR NUEVA EMPRESA */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-2">
              <Plus size={16} className="text-amber-600" /> Registrar Nueva Empresa para Reutilizar
            </h4>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Razón Social / Empresa *</label>
                <input
                  type="text"
                  placeholder="Ej: Agroindustrial Guaraní S.A."
                  value={newCompany.name}
                  onChange={e => setNewCompany({ ...newCompany, name: e.target.value })}
                  className="w-full bg-white border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">RUC *</label>
                <input
                  type="text"
                  placeholder="Ej: 80098765-4"
                  value={newCompany.ruc}
                  onChange={e => setNewCompany({ ...newCompany, ruc: e.target.value })}
                  className="w-full bg-white border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Turno / Horario Habitual</label>
                <input
                  type="text"
                  placeholder="Ej: 07:00 a 15:00 hs / Turnos Rotativos"
                  value={newCompany.workShift}
                  onChange={e => setNewCompany({ ...newCompany, workShift: e.target.value })}
                  className="w-full bg-white border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Puestos Frecuentes (separados por coma)</label>
                <input
                  type="text"
                  placeholder="Ej: Operario, Chofer, Montacarguista"
                  value={positionsInput}
                  onChange={e => setPositionsInput(e.target.value)}
                  className="w-full bg-white border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Observaciones de Factores de Riesgo</label>
              <input
                type="text"
                placeholder="Ej: Bajas temperaturas, ruido continuo, manipulación de cargas"
                value={newCompany.riskFactors?.observacionesRiesgo || ''}
                onChange={e => setNewCompany({
                  ...newCompany,
                  riskFactors: {
                    ...newCompany.riskFactors!,
                    observacionesRiesgo: e.target.value,
                  }
                })}
                className="w-full bg-white border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={handleAddCompany}
                className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-4 py-2 rounded-lg transition flex items-center gap-1.5"
              >
                <Plus size={14} /> Guardar Empresa en Lista
              </button>
            </div>
          </div>
        </div>

        {/* PIE */}
        <div className="bg-slate-50 border-t border-slate-200 p-4 flex justify-end">
          <button
            onClick={onClose}
            className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold px-4 py-2 rounded-xl transition"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
