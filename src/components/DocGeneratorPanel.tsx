import React from 'react';
import { Pencil, Save, Trash2 } from 'lucide-react';
import { BUILTIN_TEMPLATES, DOC_SPECIALTIES, placeholders } from '../data/docTemplates';
import type { CustomDocTemplate, DocContext, DocSpecialty, DocTemplate } from '../data/docTemplates';

const inputCls = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';

interface Props {
  specialty: DocSpecialty | 'all' | 'mine';
  onSpecialty: (s: DocSpecialty | 'all' | 'mine') => void;
  /** Grupos de documentos de las especialidades del médico (para "Mis especialidades"). */
  mine?: DocSpecialty[];
  custom: CustomDocTemplate[];
  selectedId: string;
  onSelect: (id: string) => void;
  template: DocTemplate;
  values: Record<string, string>;
  onValue: (id: string, v: string) => void;
  editing: boolean;
  body: string;
  onEdit: (on: boolean) => void;
  onBody: (b: string) => void;
  onSaveCustom: (title: string) => void;
  onDeleteCustom: (id: string) => void;
  ctx: DocContext;
}

/** Panel izquierdo de "Otros documentos": elegir plantilla y completar sus datos (no se imprime). */
export const DocGeneratorPanel: React.FC<Props> = p => {
  const groups: string[] = p.specialty === 'mine' ? (p.mine || []) : [p.specialty];
  const list = BUILTIN_TEMPLATES.filter(t => p.specialty === 'all' || t.specialty === 'todas' || groups.includes(t.specialty) || !!t.alsoFor?.some(a => groups.includes(a)));
  const isCustom = p.custom.some(c => c.id === p.selectedId);
  return (
    <div className="space-y-3 text-xs" data-testid="doc-panel">
      <label className="block"><span className="font-bold text-slate-700 block mb-1">Especialidad</span>
        <select className={inputCls} value={p.specialty} onChange={e => p.onSpecialty(e.target.value as DocSpecialty | 'all' | 'mine')}>
          {(p.mine?.length || 0) > 1 && <option value="mine">Mis especialidades</option>}
          <option value="all">Todas</option>
          {DOC_SPECIALTIES.filter(([id]) => id !== 'todas').map(([id, l]) => <option key={id} value={id}>{l}</option>)}
        </select>
      </label>
      <label className="block"><span className="font-bold text-slate-700 block mb-1">Documento</span>
        <select className={inputCls} value={p.selectedId} onChange={e => p.onSelect(e.target.value)} aria-label="Documento">
          <optgroup label="De la app">{list.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>
          {p.custom.length > 0 && <optgroup label="Mis plantillas">{p.custom.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>}
        </select>
      </label>
      <p className="text-[11px] text-slate-500">{p.template.description}</p>

      {p.template.fields.map(f => (
        <label key={f.id} className={f.kind === 'check' ? 'flex items-center gap-2' : 'block'}>
          {f.kind === 'check' ? (
            <><input type="checkbox" className="accent-teal-700" checked={p.values[f.id] === 'si'} onChange={e => p.onValue(f.id, e.target.checked ? 'si' : '')} /><span className="font-bold text-slate-700">{f.label}</span></>
          ) : (
            <>
              <span className="font-bold text-slate-700 block mb-1">{f.label}</span>
              {f.kind === 'textarea' ? <textarea rows={3} className={inputCls} value={p.values[f.id] || ''} placeholder={f.placeholder} onChange={e => p.onValue(f.id, e.target.value)} />
                : f.kind === 'select' ? <select className={inputCls} value={p.values[f.id] || ''} onChange={e => p.onValue(f.id, e.target.value)}>{f.options?.map(o => <option key={o}>{o}</option>)}</select>
                : <input type={f.kind === 'number' ? 'number' : f.kind} className={inputCls} value={p.values[f.id] || ''} placeholder={f.placeholder} onChange={e => p.onValue(f.id, e.target.value)} />}
            </>
          )}
        </label>
      ))}

      <div className="border-t pt-3 space-y-2">
        <button type="button" onClick={() => p.onEdit(!p.editing)} className="font-bold text-teal-700 flex items-center gap-1"><Pencil size={13} /> {p.editing ? 'Ocultar el texto' : 'Cambiar el texto del documento'}</button>
        {p.editing && (
          <>
            <textarea rows={12} className={inputCls + ' font-mono text-[11px]'} value={p.body} onChange={e => p.onBody(e.target.value)} />
            <p className="text-[11px] text-slate-500">
              # título · ## subtítulo · **negrita**. Datos que se completan solos: {Object.keys(p.ctx).map(k => `{{${k}}}`).join(' ')}.
              Cualquier otra {'{{palabra}}'} se vuelve un campo para completar.
            </p>
            <button type="button" onClick={() => { const t = window.prompt('Nombre de la plantilla:', isCustom ? p.template.title : `${p.template.title} (mía)`); if (t?.trim()) p.onSaveCustom(t.trim()); }}
              className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-bold flex items-center gap-1"><Save size={13} /> Guardar como mi plantilla</button>
            <p className="text-[11px] text-slate-400">Campos detectados: {placeholders(p.body).length}</p>
          </>
        )}
        {isCustom && (
          <button type="button" onClick={() => { if (window.confirm('¿Borrar esta plantilla propia?')) p.onDeleteCustom(p.selectedId); }} className="text-red-600 font-bold flex items-center gap-1"><Trash2 size={13} /> Borrar mi plantilla</button>
        )}
      </div>
    </div>
  );
};
