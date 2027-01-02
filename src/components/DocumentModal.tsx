import React, { useEffect, useRef, useState } from 'react';
import { Download, FolderDown, Link2, Loader2, MessageCircle, Paperclip, Printer, X } from 'lucide-react';
import { copyText, downloadBlob, isTouchDevice, pdfFromSheets, sendPdfWhatsApp, textWithLink, uploadPdfLink, waLink } from '../services/pdfShare';
import { hasValidToken, usesRedirectLogin } from '../services/googleAuth';
import { tr } from '../i18n';
import { logAccess } from '../services/accessLog';
import { PrintPortal } from './PrintPortal';
import { printWithTitle } from '../utils/format';
import { LetterheadContext, useDoctor } from '../config/doctor';
import { PERSONAL_PLACE } from '../config/practice';
import { letterheadGaps, resolveLetterhead, type PlaceRef } from '../config/letterhead';
import { markLongSheets } from '../services/printLayout';
import { LetterheadBar } from './LetterheadBar';

export interface DocTab {
  id: string;
  label: string;
}

interface DocumentModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  tabs?: DocTab[];
  activeTab?: string;
  onTab?: (id: string) => void;
  document: React.ReactNode;
  fileTitle: string; // nombre sugerido del PDF
  extraActions?: React.ReactNode;
  accent?: 'teal' | 'amber';
  /** false = el documento tiene su propio encabezado y no admite cambiar de membrete. */
  letterheads?: boolean;
  /** Lugar de donde sale el documento: decide el membrete. Sin este dato sale con el personal y se avisa. */
  place?: PlaceRef;
  /** Guarda en el registro (internación, ficha…) el membrete que eligió el médico. */
  onRememberPlace?: (placeId: string) => void;
  /** Formulario al costado de la vista previa (no se imprime). */
  sidePanel?: React.ReactNode;
  /** Paciente a quien enviar el documento por WhatsApp (activa el botón "Enviar por WhatsApp"). */
  sendTo?: { name: string; phone?: string; text?: string; what?: string };
  /** Guarda el PDF en la ficha del paciente (adjuntos), por ejemplo un consentimiento firmado en pantalla. */
  onSaveToChart?: (blob: Blob, fileName: string) => Promise<void>;
}

export const DocumentModal: React.FC<DocumentModalProps> = ({
  title,
  subtitle,
  onClose,
  tabs,
  activeTab,
  onTab,
  document: doc,
  fileTitle,
  extraActions,
  accent = 'teal',
  letterheads = true,
  place,
  onRememberPlace,
  sidePanel,
  sendTo,
  onSaveToChart,
}) => {
  const profile = useDoctor();
  const lhList = profile.letterheads || [];
  const resolved = resolveLetterhead(profile, place);
  // Lo elegido a mano vale solo mientras esta ventana está abierta: nunca pasa a otro documento.
  const [picked, setPicked] = useState<string | null>(null);
  const manual = picked !== null && (picked === PERSONAL_PLACE || lhList.some(l => l.id === picked)) && !(picked === resolved.id && resolved.status === 'lugar');
  const lhId = manual ? picked! : resolved.id;
  const lh = letterheads ? lhList.find(l => l.id === lhId) || null : null;
  const blocked = letterheadGaps(lh).blank;
  const previewRef = useRef<HTMLDivElement>(null);
  // Hojas de más de una página: se marcan para que el membrete se repita al imprimir.
  const [long, setLong] = useState(false);
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const mark = () => setLong(markLongSheets(el, document.getElementById('print-root')));
    mark();
    const ro = new ResizeObserver(mark);
    el.querySelectorAll('.doc-sheet, .doc-body > *').forEach(x => ro.observe(x));
    return () => ro.disconnect();
  });
  const [send, setSend] = useState<{ phone: string; text: string } | null>(null);
  const [busy, setBusy] = useState<'' | 'pdf' | 'wa' | 'file' | 'chart'>('');
  /** Celular: el enlace ya está listo; falta tocar "Abrir el chat" (el teléfono solo abre WhatsApp desde un toque). */
  const [chatUrl, setChatUrl] = useState('');
  const [sendMsg, setSendMsg] = useState('');
  const touch = isTouchDevice();
  const pdfName = `${fileTitle}.pdf`;
  const defaultText = () => {
    if (sendTo?.text) return sendTo.text;
    const first = (sendTo?.name || '').split(/\s+/)[0] || '';
    return tr(`Hola ${first}, le envío ${tr(sendTo?.what || 'su documento')}. Saludos, ${profile.name}.`);
  };
  const makePdf = async () => {
    if (!previewRef.current) throw new Error('No se encontró el documento.');
    return pdfFromSheets(previewRef.current);
  };
  const downloadPdf = async () => {
    setBusy('pdf'); setSendMsg('');
    try { downloadBlob(await makePdf(), pdfName); setSendMsg('PDF descargado.'); logAccess('Descargó PDF', { patient: sendTo?.name, detail: fileTitle }); }
    catch (e) { setSendMsg('No se pudo armar el PDF: ' + ((e as Error)?.message || e)); }
    finally { setBusy(''); }
  };
  const saveChart = async () => {
    if (!onSaveToChart) return;
    setBusy('chart'); setSendMsg('');
    try { await onSaveToChart(await makePdf(), pdfName); setSendMsg('Guardado en la ficha del paciente (Fotos y estudios).'); }
    catch (e) { setSendMsg('No se pudo guardar: ' + ((e as Error)?.message || e)); }
    finally { setBusy(''); }
  };
  /** Forma recomendada: PDF con enlace en el Drive del médico + chat del paciente con el mensaje ya escrito. */
  const doSend = async () => {
    if (!send) return;
    if (!hasValidToken() && usesRedirectLogin()) {
      setSendMsg('Para enviar con enlace conecte primero su cuenta de Google (Configuración > Google Drive). Mientras tanto use "Mandar el archivo PDF".');
      return;
    }
    // En la PC la pestaña del chat se abre ya, porque el navegador bloquea ventanas que se abren tarde.
    const chat = touch ? null : window.open('about:blank', '_blank');
    setBusy('wa'); setSendMsg(''); setChatUrl('');
    try {
      const link = await uploadPdfLink(await makePdf(), pdfName, true);
      const url = waLink(send.phone, textWithLink(send.text, link));
      logAccess('Envió documento por WhatsApp', { patient: sendTo?.name, detail: fileTitle });
      if (touch) {
        setChatUrl(url);
      } else {
        if (chat && !chat.closed) chat.location.href = url; else window.open(url, '_blank', 'noopener');
        setSendMsg('Se abrió el chat del paciente en WhatsApp con el mensaje y el enlace del documento. Solo pulse enviar.');
        setSend(null);
      }
    } catch (e) {
      chat?.close();
      setSendMsg(`No se pudo preparar el enlace: ${(e as Error)?.message || e}. Pruebe con "Mandar el archivo PDF".`);
    } finally { setBusy(''); }
  };
  /** Otra forma: mandar el archivo PDF en sí (celular: Compartir; PC: se descarga y se arrastra). */
  const doSendFile = async () => {
    if (!send) return;
    const chat = touch ? null : window.open('about:blank', '_blank');
    const copied = touch && copyText(send.text);
    setBusy('file'); setSendMsg(''); setChatUrl('');
    try {
      logAccess('Envió documento por WhatsApp', { patient: sendTo?.name, detail: fileTitle });
      const r = await sendPdfWhatsApp({ blob: await makePdf(), fileName: pdfName, phone: send.phone, text: send.text, preferShare: touch, chatWindow: chat });
      if (r === 'shared') { setSendMsg(copied ? 'Listo. Si el mensaje no apareció en WhatsApp, quedó copiado: mantenga apretado el cuadro de texto y elija Pegar.' : 'Listo, documento compartido.'); setSend(null); }
      else if (r === 'cancelled') setSendMsg('Envío cancelado.');
      else setSendMsg(`Se abrió WhatsApp y el PDF se descargó (${pdfName}). Arrastre el PDF al chat (o use el clip 📎 > Documento) y pulse enviar.`);
    } catch (e) {
      chat?.close();
      setSendMsg('No se pudo armar el PDF: ' + ((e as Error)?.message || e));
    } finally { setBusy(''); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const primary = accent === 'amber' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-teal-600 hover:bg-teal-700';
  const tabActive = accent === 'amber' ? 'text-amber-700 border-amber-600' : 'text-teal-700 border-teal-600';

  return (
    <div data-documento className="fixed inset-0 bg-slate-950/75 flex justify-center items-center z-50 p-2 md:p-4 print:hidden">
      <div className={'bg-white rounded-2xl w-full shadow-2xl flex flex-col max-h-[95vh] overflow-hidden ' + (sidePanel ? 'max-w-[1300px]' : 'max-w-[1000px]')}>
        <div className="bg-slate-900 text-white p-4 px-6 flex justify-between items-center">
          <div>
            <h3 className="text-base font-bold">{title}</h3>
            {subtitle ? <p className="text-[11px] text-slate-400">{subtitle}</p> : null}
          </div>
          <button onClick={onClose} className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-slate-800" title="Cerrar (Esc)">
            <X size={20} />
          </button>
        </div>

        {tabs && tabs.length > 0 ? (
          <div className="flex border-b border-slate-200 bg-slate-50 px-6 pt-3 gap-2 flex-wrap">
            {tabs.map(t => (
              <button
                key={t.id}
                onClick={() => onTab && onTab(t.id)}
                className={`px-4 py-2 text-xs font-bold rounded-t-lg border-t-2 transition ${
                  activeTab === t.id ? `bg-white ${tabActive}` : 'text-slate-500 hover:text-slate-800 border-transparent'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        ) : null}

        {letterheads ? <LetterheadBar profile={profile} resolved={resolved} written={place?.placeName} value={lhId} manual={manual} long={long} onChoose={setPicked} onRemember={onRememberPlace} /> : null}

        {sidePanel ? (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
            <div className="md:w-80 shrink-0 overflow-auto p-4 border-b md:border-b-0 md:border-r border-slate-200 max-h-[40vh] md:max-h-none">{sidePanel}</div>
            <div ref={previewRef} className="doc-preview-wrap flex-1 min-h-0">
              <LetterheadContext.Provider value={lh}>{doc}</LetterheadContext.Provider>
            </div>
          </div>
        ) : (
          <div ref={previewRef} className="doc-preview-wrap flex-1 min-h-0">
            <LetterheadContext.Provider value={lh}>{doc}</LetterheadContext.Provider>
          </div>
        )}

        {send ? (
          <div className="px-4 py-3 bg-green-50 border-t border-green-200 flex flex-col gap-2" data-testid="enviar-whatsapp">
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[11px] font-bold text-slate-700 flex flex-col gap-1">
                Celular del paciente
                <input value={send.phone} onChange={e => setSend({ ...send, phone: e.target.value })} placeholder="0981 123 456" inputMode="tel" aria-label="Celular del paciente" className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm w-40 bg-white" />
              </label>
              <label className="text-[11px] font-bold text-slate-700 flex flex-col gap-1 flex-1 min-w-[220px]">
                Mensaje
                <textarea value={send.text} onChange={e => setSend({ ...send, text: e.target.value })} rows={2} aria-label="Mensaje de WhatsApp" className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white resize-y" />
              </label>
              <button onClick={() => { setSend(null); setSendMsg(''); setChatUrl(''); }} className="px-2 py-2 text-slate-500 hover:text-slate-800 text-xs font-semibold">Cancelar</button>
            </div>
            {chatUrl ? (
              <a href={chatUrl} target="_blank" rel="noreferrer" onClick={() => { setSend(null); setChatUrl(''); setSendMsg('Se abrió el chat del paciente con el mensaje y el enlace del documento. Solo pulse enviar.'); }} data-testid="abrir-chat" className="bg-green-600 hover:bg-green-700 text-white px-4 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2">
                <MessageCircle size={18} /> Documento listo: abrir el chat de {(sendTo?.name || '').split(/\s+/)[0] || 'WhatsApp'}
              </a>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button onClick={doSend} disabled={!!busy || blocked} data-testid="enviar-enlace" className="bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5">
                  {busy === 'wa' ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />} {busy === 'wa' ? 'Preparando el documento…' : 'Enviar al chat del paciente (recomendado)'}
                </button>
                <button onClick={doSendFile} disabled={!!busy || blocked} data-testid="enviar-archivo" className="bg-white hover:bg-green-100 disabled:opacity-60 text-green-800 border border-green-300 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5">
                  {busy === 'file' ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={15} />} Mandar el archivo PDF
                </button>
              </div>
            )}
            <ul className="text-[11px] text-slate-600 list-disc pl-4 space-y-0.5">
              <li>{'Recomendado: se abre directo el chat del paciente con el mensaje y un enlace al documento. Solo hay que pulsar enviar.'}</li>
              <li>{'El PDF queda guardado en su Google Drive, carpeta "Documentos enviados". Si lo borra de ahí, el enlace deja de funcionar.'}</li>
              <li>{touch
                ? 'Mandar el archivo PDF: se abre "Compartir"; elija WhatsApp y el contacto del paciente. El mensaje queda copiado para pegarlo.'
                : 'Mandar el archivo PDF: se descarga el PDF y se abre el chat; después arrastre el PDF al chat.'}</li>
              {!send.phone.trim() ? <li>{'Sin número, WhatsApp le pedirá elegir el contacto.'}</li> : null}
            </ul>
          </div>
        ) : null}
        {sendMsg ? <p className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border-t border-slate-200" role="status">{sendMsg}</p> : null}

        <div className="p-3.5 bg-white border-t border-slate-200 flex flex-wrap justify-between items-center gap-2">
          <p className="text-[11px] text-slate-500 max-w-md">
            Para imprimir pulse “Imprimir”. Para tener el archivo use <b>“Descargar PDF”</b>{sendTo ? <> o mándelo directo con <b>“Enviar por WhatsApp”</b></> : null}.
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            {extraActions}
            {onSaveToChart ? (
              <button onClick={() => void saveChart()} disabled={!!busy || blocked} className="bg-teal-50 hover:bg-teal-100 disabled:opacity-60 text-teal-800 border border-teal-300 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5" title="Guarda este documento en PDF dentro de la ficha del paciente" data-testid="guardar-en-ficha">
                {busy === 'chart' ? <Loader2 size={15} className="animate-spin" /> : <FolderDown size={15} />} Guardar en la ficha
              </button>
            ) : null}
            <button onClick={downloadPdf} disabled={!!busy || blocked} className="bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-800 border border-slate-300 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5" title="Descarga el documento como archivo PDF">
              {busy === 'pdf' ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Descargar PDF
            </button>
            {sendTo ? (
              <button onClick={() => { setSendMsg(''); setSend(send ? null : { phone: sendTo.phone || '', text: defaultText() }); }} disabled={blocked} className="bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5" title="Envía este documento en PDF por WhatsApp">
                <MessageCircle size={15} /> Enviar por WhatsApp
              </button>
            ) : null}
            <button onClick={onClose} className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-xs font-semibold">
              Cerrar
            </button>
            <button
              onClick={() => { logAccess('Imprimió', { patient: sendTo?.name, detail: fileTitle }); printWithTitle(fileTitle); }}
              disabled={blocked}
              className={`${primary} disabled:opacity-60 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md flex items-center gap-1.5`}
            >
              <Printer size={15} /> Imprimir
            </button>
          </div>
        </div>
      </div>
      <PrintPortal>
        <LetterheadContext.Provider value={lh}>{doc}</LetterheadContext.Provider>
      </PrintPortal>
    </div>
  );
};
