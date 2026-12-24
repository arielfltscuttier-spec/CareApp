import type { FeedbackKind, FeedbackStatus } from '../services/feedback';
import { appLocale } from '../i18n';

/** `label`: como lo ve el administrador. `mine`: como lo ve el médico que escribió. */
export const FEEDBACK_STATUS: Record<FeedbackStatus, { label: string; mine: string; cls: string }> = {
  nuevo: { label: 'Nuevo', mine: 'Enviado', cls: 'bg-red-50 text-red-800' },
  visto: { label: 'Visto', mine: 'Leído', cls: 'bg-slate-100 text-slate-700' },
  'en-curso': { label: 'En curso', mine: 'En curso', cls: 'bg-amber-50 text-amber-900' },
  hecho: { label: 'Hecho', mine: 'Hecho', cls: 'bg-green-50 text-green-800' },
};
export const FEEDBACK_KIND: Record<FeedbackKind, string> = { mejora: 'Mejora', queja: 'Queja', consulta: 'Pregunta' };
export const feedbackDate = (iso: string) => new Date(iso).toLocaleString(appLocale(), { dateStyle: 'short', timeStyle: 'short' });
