import React, { useEffect, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import type { DoctorProfile, LetterStyle } from '../config/doctor';
import { DocFooter, DocHeader } from './documents/DocParts';
import { colorsFromImage, LETTER_STYLES, mix, PRESET_COLORS } from './documents/LetterStyles';
import { todayStr } from '../utils/format';

/** Hoja de ejemplo (receta) achicada para ver cómo queda el membrete. */
const SampleSheet: React.FC<{ profile: DoctorProfile; scale: number }> = ({ profile, scale }) => (
  <div style={{ width: `${210 * scale}mm`, height: `${297 * scale}mm`, overflow: 'hidden' }} className="bg-white shadow-sm pointer-events-none select-none">
    <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: '210mm' }}>
      <div className="doc-sheet">
        <div className="doc-body">
          <DocHeader profile={profile} tag="Receta médica" date={todayStr()} />
          <div className="doc-patient">
            <div><b>Paciente:</b> María Pérez</div>
            <div><b>C.I. / Documento:</b> 1.234.567</div>
            <div><b>Edad:</b> 45 años</div>
          </div>
          <div className="doc-title">Rp.</div>
          <ol className="doc-meds doc-rx">
            <li className="doc-med"><div className="doc-med-name">Amoxicilina 500 mg</div><div className="doc-med-dose">Cápsulas • Cantidad: <b>2</b> (dos) <b>cajas</b></div></li>
            <li className="doc-med"><div className="doc-med-name">Paracetamol 750 mg</div><div className="doc-med-dose">Comprimidos • Cantidad: <b>1</b> (una) <b>caja</b></div></li>
          </ol>
        </div>
        <DocFooter profile={profile} />
      </div>
    </div>
  </div>
);

export const LetterStylePicker: React.FC<{ form: DoctorProfile; onChange: (st: LetterStyle) => void }> = ({ form, onChange }) => {
  const st: LetterStyle = form.letterStyle || { id: 'sencillo', color: '#1e3a8a' };
  const [logoColors, setLogoColors] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    colorsFromImage(form.logo).then(c => { if (alive) setLogoColors(c); });
    return () => { alive = false; };
  }, [form.logo]);

  // Con un logo nuevo y el color de fábrica, se propone el color del logo.
  useEffect(() => {
    if (logoColors.length && !form.letterStyle?.color) onChange({ ...st, color: logoColors[0], color2: logoColors[1] ? mix(logoColors[1], '#ffffff', 0.25) : undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logoColors]);

  const sample = (id: string): DoctorProfile => ({
    ...form,
    name: form.name || 'Dra. Nombre Apellido',
    specialty: form.specialty || 'Especialidad',
    letterStyle: { ...st, id },
  });
  const setColor = (color: string, color2?: string) => onChange({ ...st, color, color2 });

  const Chip: React.FC<{ c: string; c2?: string; title?: string }> = ({ c, c2, title }) => {
    const on = st.color.toLowerCase() === c.toLowerCase() && (st.color2 || '') === (c2 || '');
    return (
      <button type="button" onClick={() => setColor(c, c2)} title={title || c} aria-label={title || c}
        className={'w-8 h-8 rounded-full border-2 flex items-center justify-center shrink-0 ' + (on ? 'border-slate-900 ring-2 ring-offset-1 ring-slate-400' : 'border-white shadow')}
        style={{ background: c2 ? `linear-gradient(135deg, ${c} 50%, ${c2} 50%)` : c }}>
        {on ? <Check size={14} className="text-white drop-shadow" /> : null}
      </button>
    );
  };

  return (
    <div className="border border-sky-200 bg-sky-50/40 rounded-xl p-3 space-y-3 scroll-mt-32" id="ajustes-membrete">
      <div>
        <div className="font-bold text-xs text-slate-800 flex items-center gap-1.5"><Palette size={14} /> Diseño del membrete</div>
        <p className="text-[11px] text-slate-500">Elija la forma del encabezado y del pie de sus recetas, indicaciones, informes y consentimientos. Toque un diseño y después el color.</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
        {LETTER_STYLES.map(s => {
          const on = (st.id || 'sencillo') === s.id;
          return (
            <button key={s.id} type="button" onClick={() => onChange({ ...st, id: s.id })} data-testid={`membrete-${s.id}`}
              className={'rounded-xl p-1.5 border-2 text-left transition ' + (on ? 'border-sky-600 bg-white shadow-md' : 'border-transparent hover:border-sky-300')}>
              <div className="flex justify-center"><SampleSheet profile={sample(s.id)} scale={0.19} /></div>
              <div className={'text-[11px] font-bold mt-1 flex items-center gap-1 ' + (on ? 'text-sky-800' : 'text-slate-700')}>
                {on ? <Check size={12} /> : null}{s.name}
              </div>
            </button>
          );
        })}
      </div>

      {st.id !== 'sencillo' ? (
        <div className="space-y-2.5 bg-white rounded-xl border border-slate-200 p-3">
          {logoColors.length ? (
            <div>
              <div className="text-[11px] font-bold text-slate-700 mb-1">Colores de su logo (recomendado)</div>
              <div className="flex flex-wrap gap-2">
                {logoColors.map(c => <Chip key={c} c={c} title="Color del logo" />)}
                {logoColors.length > 1 ? <Chip c={logoColors[0]} c2={mix(logoColors[1], '#ffffff', 0.25)} title="Los dos colores del logo" /> : null}
                {logoColors.length > 2 ? <Chip c={logoColors[1]} c2={mix(logoColors[2], '#ffffff', 0.25)} title="Otra combinación del logo" /> : null}
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">{form.logo ? 'Su logo no tiene colores fuertes: elija uno de abajo.' : 'Si sube su logo, aquí aparecen sus colores para que todo combine.'}</p>
          )}
          <div>
            <div className="text-[11px] font-bold text-slate-700 mb-1">Otros colores</div>
            <div className="flex flex-wrap gap-2">{PRESET_COLORS.map(c => <Chip key={c} c={c} />)}</div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-slate-700">
            <label className="flex items-center gap-1.5">Color principal
              <input type="color" value={st.color} onChange={e => onChange({ ...st, color: e.target.value })} className="w-9 h-7 rounded border border-slate-300 bg-white" />
            </label>
            <label className="flex items-center gap-1.5">Color de acompañamiento
              <input type="color" value={st.color2 || mix(st.color, '#ffffff', 0.55)} onChange={e => onChange({ ...st, color2: e.target.value })} className="w-9 h-7 rounded border border-slate-300 bg-white" />
            </label>
            {st.color2 ? <button type="button" onClick={() => onChange({ ...st, color2: undefined })} className="text-sky-700 underline font-semibold">Usar el principal más claro</button> : null}
          </div>
          <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
            <input type="checkbox" checked={!!st.watermark} disabled={!form.logo} onChange={e => onChange({ ...st, watermark: e.target.checked })} />
            Poner su logo muy suave de fondo en el centro de la hoja{!form.logo ? ' (primero suba su logo)' : ''}
          </label>
          <div className="flex justify-center pt-1">
            <SampleSheet profile={sample(st.id)} scale={0.42} />
          </div>
          <p className="text-[11px] text-slate-500 text-center">Así sale su receta. Los membretes de sanatorios no cambian.</p>
        </div>
      ) : null}
    </div>
  );
};
