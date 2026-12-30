import type { Patient } from '../types/clinical';
import { DATA_RULE, askStructured } from '../services/aiEngines';
import type { AiPrompt, EngineId } from '../services/aiEngines';

/**
 * Informe de imagen (informe asistido).
 * El médico mira el estudio y dicta; la IA solo ordena SU texto en las partes del informe.
 * La imagen no se manda a la IA y la IA no agrega hallazgos ni diagnósticos.
 */

export type StudyId = 'rx-torax' | 'rx-hueso' | 'rx-columna' | 'rx-abdomen' | 'ecg' | 'eco' | 'tc' | 'rm' | 'otro';

export interface ReportText { region: string; reason: string; findings: string; impression: string; suggestions: string }

export interface ImageReport extends ReportText {
  id: string;
  attachmentIds: string[];
  study: StudyId;
  /** Nombre del estudio cuando es «Otro». */
  studyName?: string;
  date: string;            // dd/mm/aaaa (fecha del estudio)
  dictation: string;       // lo que dictó el médico, sin tocar
  status: 'borrador' | 'confirmado';
  confirmedAt?: string;
  confirmedBy?: string;
  /** La IA ayudó a ordenar el texto (queda anotado en la ficha). */
  ai?: { source: string; at: string };
  /** Versiones ya confirmadas que se corrigieron después. */
  versions?: ImageReportVersion[];
  createdAt: string;
  editedAt: string;
  deleted?: boolean;
}
export type ImageReportVersion = ReportText & Pick<ImageReport, 'study' | 'studyName' | 'date' | 'confirmedAt' | 'confirmedBy' | 'ai'>;

/** Partes que conviene mirar en cada estudio. Solo sirven para avisar qué no se mencionó: nunca se completan solas. */
interface Part { label: string; re: RegExp }
interface StudyDef { id: StudyId; group: string; label: string; tag: string; parts: Part[] }

// Las expresiones van sin tildes (el texto se compara sin tildes) y contemplan español y portugués.
const BONES: Part = { label: 'Partes óseas', re: /\b(ose[ao]s?|oss\w*|huesos?|costillas?|costela\w*|claviculas?|fractur\w*|fratur\w*|arcos costa\w*)\b/ };
export const STUDIES: StudyDef[] = [
  { id: 'rx-torax', group: 'Radiografía', label: 'Rx de tórax', tag: 'Informe de radiografía', parts: [
    { label: 'Campos pulmonares', re: /\b(pulmon\w*|pulmao|pulmoes|parenquima\w*|opacidad\w*|infiltrad\w*|consolida\w*|condensaci\w*|nodul\w*|neumotorax|pneumotorax|atelecta\w*)\b/ },
    { label: 'Senos costofrénicos', re: /\b(costofrenic\w*|costodiafragma\w*|senos|seios|derrame\w*)\b/ },
    { label: 'Silueta cardíaca', re: /\b(cardiac\w*|cardiomegalia|corazon|coracao|cardiotoracic\w*|area cardiaca)\b/ },
    { label: 'Hilios', re: /\b(hili\w*|hilos?)\b/ },
    { label: 'Mediastino', re: /\bmediastin\w*/ },
    BONES,
  ] },
  { id: 'rx-hueso', group: 'Radiografía', label: 'Rx de hueso o articulación', tag: 'Informe de radiografía', parts: [
    { label: 'Trazos de fractura', re: /\b(fractur\w*|fratur\w*|trazos?|tracos?|fisuras?)\b/ },
    { label: 'Alineación', re: /\b(aline\w*|alinh\w*|luxaci\w*|luxac\w*|subluxa\w*|desplaza\w*|desvi\w*|ejes?|eixos?)\b/ },
    { label: 'Espacio articular', re: /\b(articula\w*|pinzamiento\w*|pincamento\w*|artros\w*)\b/ },
    { label: 'Densidad ósea', re: /\b(densidad\w*|densidade\w*|osteopeni\w*|osteoporo\w*|lesion\w* (litica|blastica)\w*|mineraliza\w*)\b/ },
    { label: 'Partes blandas', re: /\b(partes blandas|partes moles|tejidos? blandos?|edema)\b/ },
  ] },
  { id: 'rx-columna', group: 'Radiografía', label: 'Rx de columna', tag: 'Informe de radiografía', parts: [
    { label: 'Alineación', re: /\b(aline\w*|alinh\w*|lordosis|lordose|cifosis|cifose|escoliosis|escoliose|listesis|listese|espondilolist\w*)\b/ },
    { label: 'Cuerpos vertebrales', re: /\b(cuerpos?|corpos?|vertebra\w*|osteofit\w*|aplasta\w*|acuna\w*)\b/ },
    { label: 'Espacios discales', re: /\b(disca\w*|discos?|intersomatic\w*|intervertebra\w*|pinzamiento\w*)\b/ },
    { label: 'Pedículos y apófisis', re: /\b(pedicul\w*|apofis\w*|arcos? posterior\w*|facetar\w*)\b/ },
  ] },
  { id: 'rx-abdomen', group: 'Radiografía', label: 'Rx de abdomen', tag: 'Informe de radiografía', parts: [
    { label: 'Distribución del aire en las asas', re: /\b(asas?|alcas?|gas|gases|aire|ar intestinal|distens\w*|dilata\w*)\b/ },
    { label: 'Niveles hidroaéreos', re: /\b(niveles|niveis|hidroaere\w*)\b/ },
    { label: 'Aire libre', re: /\b(aire libre|ar livre|neumoperitoneo|pneumoperitonio)\b/ },
    { label: 'Calcificaciones', re: /\b(calcific\w*|litiasis|litiase|calculos?)\b/ },
    BONES,
  ] },
  { id: 'ecg', group: 'Electrocardiograma', label: 'Electrocardiograma', tag: 'Informe de electrocardiograma', parts: [
    { label: 'Ritmo', re: /\b(ritm\w*|sinusal\w*|fibrilaci\w*|fibrilac\w*|aleteo|flutter)\b/ },
    { label: 'Frecuencia', re: /\b(frecuencia\w*|frequencia\w*|fc|lpm|bpm|latidos|taquicardi\w*|bradicardi\w*)\b/ },
    { label: 'Eje', re: /\b(ejes?|eixos?)\b/ },
    { label: 'Intervalo PR', re: /\b(pr|p-r|bloqueo a-?v|bloqueio a-?v|auriculoventricular\w*|atrioventricular\w*)\b/ },
    { label: 'QRS', re: /\b(qrs|bloque[oi]\w* (completo |incompleto )?(de |do )?(la )?ram[ao]\w*|hemibloque\w*)\b/ },
    { label: 'Segmento ST', re: /\b(st|s-t|supradesnivel\w*|infradesnivel\w*|supra|infra)\b/ },
    { label: 'Onda T', re: /\b(ondas? t|t (negativ|invertid|plan|picud|alt|apiculad)\w*|repolariza\w*)\b/ },
    { label: 'Intervalo QT', re: /\b(qt|qtc|q-t)\b/ },
  ] },
  { id: 'eco', group: 'Ecografía', label: 'Ecografía', tag: 'Informe de ecografía', parts: [] },
  { id: 'tc', group: 'Tomografía', label: 'Tomografía', tag: 'Informe de tomografía', parts: [] },
  { id: 'rm', group: 'Resonancia', label: 'Resonancia', tag: 'Informe de resonancia', parts: [] },
  { id: 'otro', group: 'Otro', label: 'Otro estudio', tag: 'Informe de estudio', parts: [] },
];
export const studyDef = (id: string) => STUDIES.find(s => s.id === id) || STUDIES[STUDIES.length - 1];
export const studyLabel = (r: Pick<ImageReport, 'study' | 'studyName'>) => (r.study === 'otro' && r.studyName?.trim() ? r.studyName.trim() : studyDef(r.study).label);

export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Partes del estudio que no aparecen en el texto. */
export function notMentioned(study: StudyId, text: string): string[] {
  const t = plain(text);
  return studyDef(study).parts.filter(p => !p.re.test(t)).map(p => p.label);
}

/** Estudio sugerido por la descripción que ya tiene el adjunto («Rx tórax», «ECG»…). Si no se sabe, «otro»: lo elige el médico. */
export function guessStudy(note: string): StudyId {
  const t = plain(note);
  if (/\b(ecg|ekg|electrocardio\w*|eletrocardio\w*)\b/.test(t)) return 'ecg';
  if (/\b(eco|ecografia|ecocardio\w*|ultras\w*)\b/.test(t)) return 'eco';
  if (/\b(tc|tac|tomogra\w*)\b/.test(t)) return 'tc';
  if (/\b(rm|rmn|resonancia|ressonancia)\b/.test(t)) return 'rm';
  if (/\b(columna|coluna|cervical|lumba\w*|dorsal|sacr\w*)\b/.test(t)) return 'rx-columna';
  if (/\babdom\w*/.test(t)) return 'rx-abdomen';
  if (/\b(rodilla|joelho|mano|mao|muneca|punho|codo|cotovelo|hombro|ombro|cadera|quadril|tobillo|tornozelo|pie|pe|femur|tibia|perone|humero|radio|cubito|pelvis|dedo)\b/.test(t)) return 'rx-hueso';
  if (/\b(rx|radiogra\w*|placas?|torax)\b/.test(t)) return 'rx-torax';
  return 'otro';
}

// ---------------------------------------------------------------
// Control de lo que devuelve la IA (se hace en el equipo, sin IA)
// ---------------------------------------------------------------
const words = (s: string) => plain(s).match(/[a-z]+|\d+(?:[.,]\d+)?/g) || [];
const SMALL_NUM: Record<string, string> = { un: '1', una: '1', uno: '1', um: '1', uma: '1', dos: '2', dois: '2', duas: '2', tres: '3', cuatro: '4', quatro: '4', cinco: '5', seis: '6', siete: '7', sete: '7', ocho: '8', oito: '8', nueve: '9', nove: '9', diez: '10', dez: '10' };
const isNum = (w: string) => /^\d/.test(w);
const canon = (w: string) => (isNum(w) ? w.replace(',', '.') : w);
/** Palabras que cambian el sentido del informe: lado y negación. */
const SIDE = (w: string) => (/^derech|^direit/.test(w) ? 'derecha' : /^izquierd|^esquerd/.test(w) ? 'izquierda' : /^bilateral/.test(w) ? 'bilateral' : '');
const NEG = new Set(['no', 'sin', 'nao', 'sem', 'ni', 'nem', 'ausencia', 'ausente', 'ausentes', 'niega', 'descarta']);
const SAFE = new Set(['para', 'como', 'este', 'esta', 'estos', 'estas', 'desde', 'hasta', 'entre', 'sobre', 'segun', 'ambos', 'ambas', 'observa', 'observan', 'visualiza', 'visualizan', 'evidencia', 'evidencian', 'presenta', 'presentan', 'aprecia', 'aprecian', 'identifica', 'identifican', 'nivel', 'radiografia', 'electrocardiograma', 'eletrocardiograma', 'estudio', 'sugiere', 'solicita', 'realizar', 'paciente', 'com', 'pela', 'pelo', 'numa', 'apresenta']);
/** Palabras del dictado que es normal que no pasen al informe (nombres de las partes, muletillas). */
const FILLER = new Set(['impresion', 'impressao', 'conclusion', 'conclusao', 'hallazgo', 'hallazgos', 'achado', 'achados', 'motivo', 'informe', 'laudo', 'sugerencia', 'sugerencias', 'sugestao', 'sugestoes', 'punto', 'ponto', 'aparte', 'bueno', 'vemos', 'tambien', 'tambem', 'ademas', 'demas', 'entonces', 'entao']);

export interface AiCheck {
  /** Palabras o números del informe que no estaban en el dictado. */
  added: string[];
  /** Palabras, números, lados o negaciones del dictado que se perdieron. */
  lost: string[];
}

/** Compara el dictado con lo que devolvió la IA. No corrige nada: avisa para que el médico mire. */
export function checkAgainstDictation(dictation: string, report: string, study = ''): AiCheck {
  const src = words(dictation), out = words(report);
  const srcNums = new Set(src.flatMap(w => (isNum(w) ? [canon(w)] : SMALL_NUM[w] ? [SMALL_NUM[w]] : [])));
  const outNums = new Set(out.flatMap(w => (isNum(w) ? [canon(w)] : SMALL_NUM[w] ? [SMALL_NUM[w]] : [])));
  const stems = new Set([...src, ...words(study)].map(w => w.slice(0, 5)));
  const outStems = new Set([...out, ...words(study)].map(w => w.slice(0, 5)));
  const added: string[] = [], lost: string[] = [];
  const push = (l: string[], w: string) => { if (!l.includes(w)) l.push(w); };

  const original = report.match(/[\p{L}]+|\d+(?:[.,]\d+)?/gu) || [];
  for (const o of original) {
    const w = plain(o);
    if (isNum(w)) { if (!srcNums.has(canon(w))) push(added, o); continue; }
    if (w.length < 4 || SAFE.has(w) || SMALL_NUM[w] || NEG.has(w) || SIDE(w)) continue;
    if (!stems.has(w.slice(0, 5))) push(added, o.toLowerCase());
  }
  const count = (list: string[], f: (w: string) => string) => {
    const m = new Map<string, number>();
    for (const w of list) { const k = f(w); if (k) m.set(k, (m.get(k) || 0) + 1); }
    return m;
  };
  const sS = count(src, SIDE), sO = count(out, SIDE);
  for (const k of ['derecha', 'izquierda', 'bilateral']) {
    if ((sS.get(k) || 0) > 0 && !sO.get(k)) push(lost, k);
    if (!sS.get(k) && (sO.get(k) || 0) > 0) push(added, k);
  }
  const neg = (w: string) => (NEG.has(w) ? 'neg' : '');
  const nS = count(src, neg).get('neg') || 0, nO = count(out, neg).get('neg') || 0;
  if (nO < nS) push(lost, 'una negación (no / sin)');
  if (nO > nS) push(added, 'una negación (no / sin)');
  // Un hallazgo dictado que no pasó al informe.
  for (const o of dictation.replace(/\[(paciente|C\.I\.)\]/g, ' ').match(/\p{L}+/gu) || []) {
    const w = plain(o);
    if (w.length < 5 || SAFE.has(w) || FILLER.has(w) || SMALL_NUM[w] || NEG.has(w) || SIDE(w)) continue;
    if (!outStems.has(w.slice(0, 5))) push(lost, o.toLowerCase());
  }
  // Solo los números escritos con cifras: «una» o «dos» sueltos dan avisos de más.
  for (const w of src) if (isNum(w) && !outNums.has(canon(w))) push(lost, w);
  return { added, lost };
}

// ---------------------------------------------------------------
// Pedido a la IA
// ---------------------------------------------------------------
const str = { type: 'string' };
const SCHEMA = {
  type: 'object',
  properties: { region: str, reason: str, findings: str, impression: str, suggestions: str },
  required: ['region', 'reason', 'findings', 'impression', 'suggestions'],
  additionalProperties: false,
};

export function reportPrompt(study: string, text: string): AiPrompt {
  const system = `Sos el secretario de redacción de un médico. El médico ya miró un estudio (${study}) y dictó lo que vio; el reconocimiento de voz lo pasó a texto y puede tener palabras mal reconocidas. Vos NO viste el estudio.
${DATA_RULE}

Tu única tarea es repartir SU texto en las partes del informe, en español, con redacción médica breve.
Reglas estrictas:
- Usá SOLO lo que el médico dijo. No agregues hallazgos, medidas, diagnósticos, grados de certeza ni recomendaciones.
- No completes con frases de normalidad ("resto normal", "sin otras alteraciones") si el médico no las dijo.
- No interpretes: si describió un hallazgo pero no dijo qué significa, dejá "impression" vacío ("").
- No cambies lado (derecha/izquierda), números, medidas ni negaciones. No omitas nada de lo que dijo.
- Corregí solo palabras médicas mal reconocidas por el dictado cuando sea evidente.
- region: zona y proyección (ej. "Tórax, frente"). reason: motivo del pedido. findings: hallazgos, uno por renglón. impression: la impresión o conclusión que dijo el médico. suggestions: controles o estudios que el médico pidió.
- Lo que no se dijo queda vacío ("").
- No escribas nombres ni documentos de personas.`;
  return { system, user: `Dictado:\n"""\n${text}\n"""` };
}

export async function organizeReport(engine: EngineId, study: string, anonymous: string): Promise<{ text: ReportText; source: string }> {
  const { data, source } = await askStructured(engine, reportPrompt(study, anonymous), SCHEMA, 'informe_imagen');
  const s = (v: unknown) => String(v ?? '').trim();
  const text = { region: s(data?.region), reason: s(data?.reason), findings: s(data?.findings), impression: s(data?.impression), suggestions: s(data?.suggestions) };
  if (!text.findings && !text.impression) throw new Error('La IA no devolvió el informe. Pruebe de nuevo o páselo sin IA.');
  return { text, source };
}

// ---------------------------------------------------------------
// Guardado
// ---------------------------------------------------------------
export const aliveReports = (p: Pick<Patient, 'imageReports'>) => (p.imageReports || []).filter(r => !r.deleted);
export const reportOf = (p: Pick<Patient, 'imageReports'>, attachmentId: string) =>
  aliveReports(p).filter(r => r.attachmentIds.includes(attachmentId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

/** Guarda el informe. Si el que estaba ya fue confirmado, esa versión queda en el historial. */
export function saveReport(list: ImageReport[] | undefined, r: ImageReport, now = new Date().toISOString()): ImageReport[] {
  const all = list || [];
  const old = all.find(x => x.id === r.id);
  const versions = [...(old?.versions || [])];
  if (old?.status === 'confirmado') {
    const { study, studyName, date, region, reason, findings, impression, suggestions, confirmedAt, confirmedBy, ai } = old;
    versions.push({ study, studyName, date, region, reason, findings, impression, suggestions, confirmedAt, confirmedBy, ai });
  }
  const next: ImageReport = { ...r, ...(versions.length ? { versions } : {}), editedAt: now };
  return old ? all.map(x => (x.id === r.id ? next : x)) : [...all, next];
}
