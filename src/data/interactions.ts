/**
 * Avisos al recetar: interacciones importantes entre remedios y ajuste por función renal.
 * Lista corta, de las interacciones más frecuentes y graves en la consulta. Es una AYUDA:
 * no reemplaza el criterio del médico ni una base de datos completa.
 */

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Grupos de remedios por palabras del nombre (genérico o marca común en PY/BR). */
const GROUPS: Record<string, string[]> = {
  antivitK: ['warfarin', 'acenocumarol', 'sintrom', 'marevan', 'coumadin'],
  doac: ['rivaroxaban', 'xarelto', 'apixaban', 'eliquis', 'dabigatran', 'pradaxa', 'edoxaban'],
  aine: ['ibuprofeno', 'ibuprofen', 'diclofenac', 'naproxeno', 'naproxen', 'ketorolac', 'ketoprofeno', 'meloxicam', 'piroxicam', 'nimesulida', 'indometacina', 'celecoxib', 'etoricoxib', 'aceclofenac', 'dexketoprofeno'],
  aas: ['acido acetilsalicilico', 'aspirina', 'aas '],
  clopidogrel: ['clopidogrel', 'ticagrelor', 'prasugrel'],
  ieca: ['enalapril', 'captopril', 'lisinopril', 'ramipril', 'perindopril'],
  ara2: ['losartan', 'valsartan', 'irbesartan', 'telmisartan', 'candesartan', 'olmesartan'],
  ahorraK: ['espironolactona', 'eplerenona', 'amilorida', 'triamtereno'],
  potasio: ['cloruro de potasio', 'potasio', 'kcl'],
  tiazida: ['hidroclorotiazida', 'clortalidona', 'indapamida'],
  asa: ['furosemida', 'bumetanida', 'torasemida'],
  estatinaCyp: ['simvastatina', 'atorvastatina', 'lovastatina'],
  macrolido: ['claritromicina', 'eritromicina'],
  azolFuerte: ['ketoconazol', 'itraconazol', 'voriconazol', 'posaconazol'],
  fluconazol: ['fluconazol'],
  gemfibrozil: ['gemfibrozil'],
  nitrato: ['isosorbide', 'isosorbida', 'nitroglicerina', 'mononitrato', 'dinitrato'],
  ipde5: ['sildenafil', 'tadalafil', 'vardenafil'],
  isrs: ['fluoxetina', 'sertralina', 'paroxetina', 'escitalopram', 'citalopram', 'fluvoxamina', 'venlafaxina', 'desvenlafaxina', 'duloxetina'],
  serotonin: ['tramadol', 'sumatriptan', 'rizatriptan', 'zolmitriptan', 'linezolid', 'metoclopramida', 'trazodona'],
  qt: ['azitromicina', 'claritromicina', 'eritromicina', 'levofloxacin', 'moxifloxacin', 'ciprofloxacin', 'ondansetron', 'domperidona', 'haloperidol', 'amiodarona', 'citalopram', 'escitalopram', 'hidroxicloroquina', 'quetiapina', 'fluconazol', 'sotalol', 'metadona'],
  ibp: ['omeprazol', 'esomeprazol'],
  digoxina: ['digoxina'],
  amiodarona: ['amiodarona'],
  verapamilo: ['verapamilo', 'diltiazem'],
  litio: ['litio', 'carbonato de litio'],
  metotrexato: ['metotrexato'],
  tmpsmx: ['trimetoprima', 'sulfametoxazol', 'cotrimoxazol', 'bactrim'],
  sedante: ['clonazepam', 'alprazolam', 'diazepam', 'lorazepam', 'bromazepam', 'midazolam', 'zolpidem'],
  opioide: ['tramadol', 'morfina', 'codeina', 'oxicodona', 'fentanilo', 'metadona', 'tapentadol', 'buprenorfina'],
  gabapent: ['pregabalina', 'gabapentina'],
  alopurinol: ['alopurinol'],
  azatioprina: ['azatioprina', 'mercaptopurina'],
  sulfonilurea: ['glibenclamida', 'glimepirida', 'gliclazida', 'glipizida'],
  quinolona: ['ciprofloxacin', 'levofloxacin', 'moxifloxacin', 'norfloxacin'],
  corticoide: ['prednisona', 'prednisolona', 'dexametasona', 'betametasona', 'metilprednisolona', 'hidrocortisona', 'deflazacort'],
  teofilina: ['teofilina', 'aminofilina'],
  tizanidina: ['tizanidina'],
  anticonceptivo: ['etinilestradiol', 'levonorgestrel', 'drospirenona', 'desogestrel', 'gestodeno', 'anticonceptivo'],
  inductor: ['rifampicina', 'carbamazepina', 'fenitoina', 'fenobarbital'],
  metformina: ['metformina'],
  colchicina: ['colchicina'],
  betabloq: ['propranolol', 'atenolol', 'metoprolol', 'bisoprolol', 'carvedilol', 'nebivolol'],
  // Remedios para bajar de peso
  anorexigeno: ['fentermina', 'anfepramona', 'dietilpropion', 'mazindol', 'sibutramina'],
  sibutramina: ['sibutramina'],
  imao: ['selegilina', 'rasagilina', 'moclobemida', 'tranilcipromina', 'fenelzina'],
  naltrexona: ['naltrexona'],
  bupropion: ['bupropion'],
  tramadol: ['tramadol'],
  topiramato: ['topiramato'],
  glp1: ['semaglutida', 'tirzepatida', 'liraglutida', 'dulaglutida', 'exenatida', 'ozempic', 'wegovy', 'mounjaro', 'saxenda', 'victoza', 'rybelsus'],
  insulina: ['insulina', 'glargina', 'degludec', 'detemir', 'nph', 'lispro', 'aspart', 'glulisina'],
  orlistat: ['orlistat', 'xenical'],
  levotiroxina: ['levotiroxina', 'eutirox', 'synthroid'],
};

const inGroup = (drug: string, g: string) => { const d = ` ${norm(drug)} `; return GROUPS[g].some(w => d.includes(norm(w))); };

export type Severity = 'grave' | 'moderada';
interface Rule { a: string; b: string; sev: Severity; text: string }

const RULES: Rule[] = [
  { a: 'antivitK', b: 'aine', sev: 'grave', text: 'Riesgo alto de sangrado.' },
  { a: 'antivitK', b: 'aas', sev: 'grave', text: 'Riesgo alto de sangrado.' },
  { a: 'antivitK', b: 'clopidogrel', sev: 'grave', text: 'Riesgo alto de sangrado.' },
  { a: 'antivitK', b: 'tmpsmx', sev: 'grave', text: 'Sube mucho el RIN (INR): riesgo de sangrado.' },
  { a: 'antivitK', b: 'fluconazol', sev: 'grave', text: 'Sube el RIN (INR): riesgo de sangrado.' },
  { a: 'antivitK', b: 'macrolido', sev: 'moderada', text: 'Puede subir el RIN (INR). Controlar.' },
  { a: 'antivitK', b: 'quinolona', sev: 'moderada', text: 'Puede subir el RIN (INR). Controlar.' },
  { a: 'antivitK', b: 'amiodarona', sev: 'grave', text: 'Sube el RIN (INR): bajar la dosis del anticoagulante y controlar.' },
  { a: 'doac', b: 'aine', sev: 'grave', text: 'Riesgo alto de sangrado.' },
  { a: 'doac', b: 'aas', sev: 'moderada', text: 'Más riesgo de sangrado: usar juntos solo si hay indicación clara.' },
  { a: 'doac', b: 'clopidogrel', sev: 'moderada', text: 'Más riesgo de sangrado: usar juntos solo si hay indicación clara.' },
  { a: 'doac', b: 'azolFuerte', sev: 'grave', text: 'Sube el nivel del anticoagulante: evitar.' },
  { a: 'doac', b: 'inductor', sev: 'grave', text: 'Baja el efecto del anticoagulante: evitar.' },
  { a: 'antivitK', b: 'doac', sev: 'grave', text: 'Dos anticoagulantes juntos.' },
  { a: 'aine', b: 'aine', sev: 'moderada', text: 'Dos antiinflamatorios juntos: más daño de estómago y riñón sin más beneficio.' },
  { a: 'ieca', b: 'ara2', sev: 'grave', text: 'Doble bloqueo: más riesgo de potasio alto y daño renal. No se recomienda.' },
  { a: 'ieca', b: 'ahorraK', sev: 'moderada', text: 'Riesgo de potasio alto: controlar potasio y creatinina.' },
  { a: 'ara2', b: 'ahorraK', sev: 'moderada', text: 'Riesgo de potasio alto: controlar potasio y creatinina.' },
  { a: 'ieca', b: 'potasio', sev: 'moderada', text: 'Riesgo de potasio alto.' },
  { a: 'ara2', b: 'potasio', sev: 'moderada', text: 'Riesgo de potasio alto.' },
  { a: 'ahorraK', b: 'potasio', sev: 'grave', text: 'Riesgo de potasio alto.' },
  { a: 'ieca', b: 'tmpsmx', sev: 'moderada', text: 'Trimetoprima sube el potasio.' },
  { a: 'ara2', b: 'tmpsmx', sev: 'moderada', text: 'Trimetoprima sube el potasio.' },
  { a: 'ieca', b: 'aine', sev: 'moderada', text: 'El antiinflamatorio baja el efecto y puede dañar el riñón (más si además toma diurético).' },
  { a: 'ara2', b: 'aine', sev: 'moderada', text: 'El antiinflamatorio baja el efecto y puede dañar el riñón (más si además toma diurético).' },
  { a: 'estatinaCyp', b: 'macrolido', sev: 'grave', text: 'Riesgo de daño muscular (rabdomiólisis): suspender la estatina durante el antibiótico o usar azitromicina.' },
  { a: 'estatinaCyp', b: 'azolFuerte', sev: 'grave', text: 'Riesgo de daño muscular (rabdomiólisis).' },
  { a: 'estatinaCyp', b: 'gemfibrozil', sev: 'grave', text: 'Riesgo de daño muscular: preferir fenofibrato.' },
  { a: 'estatinaCyp', b: 'amiodarona', sev: 'moderada', text: 'Más riesgo muscular: simvastatina máximo 20 mg.' },
  { a: 'nitrato', b: 'ipde5', sev: 'grave', text: 'Baja de presión grave. Contraindicado.' },
  { a: 'isrs', b: 'serotonin', sev: 'grave', text: 'Riesgo de síndrome serotoninérgico.' },
  { a: 'isrs', b: 'isrs', sev: 'grave', text: 'Dos antidepresivos serotoninérgicos: riesgo de síndrome serotoninérgico.' },
  { a: 'isrs', b: 'aine', sev: 'moderada', text: 'Más riesgo de sangrado digestivo: considerar protector gástrico.' },
  { a: 'clopidogrel', b: 'ibp', sev: 'moderada', text: 'Omeprazol/esomeprazol bajan el efecto del clopidogrel: preferir pantoprazol.' },
  { a: 'digoxina', b: 'amiodarona', sev: 'grave', text: 'Sube la digoxina: bajar la dosis a la mitad y controlar.' },
  { a: 'digoxina', b: 'verapamilo', sev: 'moderada', text: 'Sube la digoxina y enlentece el pulso.' },
  { a: 'digoxina', b: 'macrolido', sev: 'moderada', text: 'Sube la digoxina.' },
  { a: 'litio', b: 'ieca', sev: 'grave', text: 'Sube el litio: riesgo de intoxicación.' },
  { a: 'litio', b: 'ara2', sev: 'grave', text: 'Sube el litio: riesgo de intoxicación.' },
  { a: 'litio', b: 'tiazida', sev: 'grave', text: 'Sube el litio: riesgo de intoxicación.' },
  { a: 'litio', b: 'aine', sev: 'grave', text: 'Sube el litio: riesgo de intoxicación.' },
  { a: 'metotrexato', b: 'tmpsmx', sev: 'grave', text: 'Toxicidad grave de metotrexato (médula ósea).' },
  { a: 'metotrexato', b: 'aine', sev: 'moderada', text: 'Puede subir el metotrexato (más en dosis altas o con riñón débil).' },
  { a: 'sedante', b: 'opioide', sev: 'grave', text: 'Sedación y depresión respiratoria.' },
  { a: 'gabapent', b: 'opioide', sev: 'moderada', text: 'Más sedación y riesgo respiratorio.' },
  { a: 'sedante', b: 'sedante', sev: 'moderada', text: 'Dos sedantes juntos: caídas y sedación.' },
  { a: 'alopurinol', b: 'azatioprina', sev: 'grave', text: 'Toxicidad grave en médula ósea: bajar azatioprina al 25 % o evitar.' },
  { a: 'sulfonilurea', b: 'fluconazol', sev: 'moderada', text: 'Riesgo de hipoglucemia.' },
  { a: 'sulfonilurea', b: 'macrolido', sev: 'moderada', text: 'Riesgo de hipoglucemia.' },
  { a: 'sulfonilurea', b: 'quinolona', sev: 'moderada', text: 'Puede dar hipo o hiperglucemia.' },
  { a: 'quinolona', b: 'corticoide', sev: 'moderada', text: 'Más riesgo de rotura de tendón (sobre todo en mayores de 60).' },
  { a: 'quinolona', b: 'teofilina', sev: 'moderada', text: 'Sube la teofilina.' },
  { a: 'quinolona', b: 'tizanidina', sev: 'grave', text: 'Ciprofloxacina sube mucho la tizanidina: hipotensión y sedación. Contraindicado.' },
  { a: 'anticonceptivo', b: 'inductor', sev: 'grave', text: 'Falla del anticonceptivo: usar otro método.' },
  { a: 'colchicina', b: 'macrolido', sev: 'grave', text: 'Toxicidad por colchicina.' },
  { a: 'colchicina', b: 'azolFuerte', sev: 'grave', text: 'Toxicidad por colchicina.' },
  { a: 'verapamilo', b: 'betabloq', sev: 'moderada', text: 'Pulso muy lento o bloqueo cardíaco.' },
  { a: 'amiodarona', b: 'betabloq', sev: 'moderada', text: 'Pulso lento: controlar.' },
  // Remedios para bajar de peso
  { a: 'anorexigeno', b: 'anorexigeno', sev: 'grave', text: 'Dos anorexígenos juntos: no se combinan (presión, pulso y arritmias).' },
  { a: 'anorexigeno', b: 'imao', sev: 'grave', text: 'Crisis hipertensiva: contraindicado (esperar 14 días sin el IMAO).' },
  { a: 'sibutramina', b: 'isrs', sev: 'grave', text: 'Riesgo de síndrome serotoninérgico: no combinar.' },
  { a: 'sibutramina', b: 'serotonin', sev: 'grave', text: 'Riesgo de síndrome serotoninérgico: no combinar.' },
  { a: 'naltrexona', b: 'opioide', sev: 'grave', text: 'La naltrexona bloquea el opioide y puede dar abstinencia: no combinar.' },
  { a: 'bupropion', b: 'imao', sev: 'grave', text: 'Crisis hipertensiva: contraindicado.' },
  { a: 'bupropion', b: 'tramadol', sev: 'moderada', text: 'Más riesgo de convulsiones.' },
  { a: 'bupropion', b: 'betabloq', sev: 'moderada', text: 'Bupropión sube el metoprolol/carvedilol (CYP2D6): controlar pulso y presión.' },
  { a: 'topiramato', b: 'anticonceptivo', sev: 'moderada', text: 'Topiramato puede bajar el efecto del anticonceptivo: usar además un método de barrera.' },
  { a: 'glp1', b: 'glp1', sev: 'grave', text: 'Dos agonistas GLP-1 juntos: no se combinan.' },
  { a: 'glp1', b: 'sulfonilurea', sev: 'moderada', text: 'Riesgo de hipoglucemia: bajar la sulfonilurea al empezar.' },
  { a: 'glp1', b: 'insulina', sev: 'moderada', text: 'Riesgo de hipoglucemia: bajar la insulina al empezar.' },
  { a: 'glp1', b: 'anticonceptivo', sev: 'moderada', text: 'Tirzepatida baja el efecto del anticonceptivo oral (y los vómitos también): método de barrera 4 semanas al iniciar y en cada aumento.' },
  { a: 'orlistat', b: 'levotiroxina', sev: 'moderada', text: 'Separar 4 horas: el orlistat baja la absorción de la levotiroxina.' },
  { a: 'orlistat', b: 'antivitK', sev: 'moderada', text: 'Puede cambiar el RIN (INR): controlar.' },
];

export interface DrugAlert { sev: Severity; title: string; text: string }

/**
 * Revisa interacciones dentro de la receta nueva y con lo que el paciente ya toma.
 * `current` = remedios que viene tomando (para avisar también contra ellos).
 */
export function interactionAlerts(newDrugs: string[], current: string[] = []): DrugAlert[] {
  const nd = newDrugs.map(s => s.trim()).filter(Boolean);
  const cur = current.map(s => s.trim()).filter(Boolean).filter(c => !nd.some(n => norm(n) === norm(c)));
  const out: DrugAlert[] = [];
  const seen = new Set<string>();
  const check = (x: string, y: string, curY: boolean) => {
    for (const r of RULES) {
      const hit = (inGroup(x, r.a) && inGroup(y, r.b)) || (inGroup(x, r.b) && inGroup(y, r.a));
      if (!hit) continue;
      const key = [norm(x), norm(y)].sort().join('|') + r.text;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ sev: r.sev, title: `${x} + ${y}${curY ? ' (ya lo toma)' : ''}`, text: r.text });
    }
  };
  for (let i = 0; i < nd.length; i++) {
    for (let j = i + 1; j < nd.length; j++) check(nd[i], nd[j], false);
    for (const c of cur) check(nd[i], c, true);
  }
  // Prolongación del QT: dos o más remedios que alargan el QT
  const qt = [...nd, ...cur].filter(d => inGroup(d, 'qt'));
  if (qt.length >= 2 && qt.some(d => nd.includes(d))) out.push({ sev: 'moderada', title: qt.join(' + '), text: 'Varios remedios que alargan el QT: riesgo de arritmia. Pedir ECG si hay factores de riesgo.' });
  return out.sort((a, b) => (a.sev === b.sev ? 0 : a.sev === 'grave' ? -1 : 1));
}

/** Ajustes por función renal (filtración CKD-EPI en ml/min/1,73 m²). */
const RENAL: { g: string; max: number; sev: Severity; text: string }[] = [
  { g: 'metformina', max: 30, sev: 'grave', text: 'Metformina contraindicada con filtración < 30.' },
  { g: 'metformina', max: 45, sev: 'moderada', text: 'Filtración 30–44: metformina máximo 1000 mg/día; no empezar de cero.' },
  { g: 'aine', max: 30, sev: 'grave', text: 'Evitar antiinflamatorios con filtración < 30.' },
  { g: 'aine', max: 60, sev: 'moderada', text: 'Antiinflamatorio con riñón débil: lo mínimo y por pocos días.' },
  { g: 'ahorraK', max: 30, sev: 'grave', text: 'Espironolactona/eplerenona: evitar con filtración < 30 (riesgo de potasio alto).' },
  { g: 'tmpsmx', max: 30, sev: 'moderada', text: 'Cotrimoxazol: la mitad de la dosis con filtración 15–30; evitar < 15.' },
  { g: 'gabapent', max: 60, sev: 'moderada', text: 'Pregabalina/gabapentina: bajar la dosis según la filtración.' },
  { g: 'sulfonilurea', max: 60, sev: 'moderada', text: 'Sulfonilureas con riñón débil: riesgo de hipoglucemia (evitar glibenclamida; preferir gliclazida).' },
  { g: 'colchicina', max: 30, sev: 'moderada', text: 'Colchicina: bajar la dosis con filtración < 30.' },
  { g: 'digoxina', max: 50, sev: 'moderada', text: 'Digoxina: bajar la dosis y controlar niveles.' },
  { g: 'doac', max: 30, sev: 'moderada', text: 'Anticoagulante directo con filtración < 30: revisar dosis (dabigatrán contraindicado).' },
  { g: 'doac', max: 50, sev: 'moderada', text: 'Anticoagulante directo con filtración < 50: puede requerir dosis reducida (rivaroxabán 15 mg).' },
  { g: 'quinolona', max: 50, sev: 'moderada', text: 'Levofloxacina/ciprofloxacina: ajustar el intervalo con filtración < 50.' },
  { g: 'litio', max: 60, sev: 'grave', text: 'Litio con riñón débil: riesgo de intoxicación; controlar niveles.' },
  { g: 'metotrexato', max: 60, sev: 'grave', text: 'Metotrexato con riñón débil: reducir o evitar.' },
];
const RENAL_EXTRA: { words: string[]; max: number; sev: Severity; text: string }[] = [
  { words: ['nitrofurantoina'], max: 30, sev: 'grave', text: 'Nitrofurantoína: no sirve y es tóxica con filtración < 30.' },
  { words: ['enoxaparina'], max: 30, sev: 'moderada', text: 'Enoxaparina: con filtración < 30, 1 mg/kg una vez por día.' },
  { words: ['aciclovir', 'valaciclovir'], max: 50, sev: 'moderada', text: 'Aciclovir/valaciclovir: ajustar la dosis por la filtración.' },
  { words: ['alopurinol'], max: 60, sev: 'moderada', text: 'Alopurinol: empezar con dosis baja y subir de a poco.' },
];

export function renalAlerts(drugs: string[], egfr: number | null): DrugAlert[] {
  if (egfr == null) return [];
  const out: DrugAlert[] = [];
  for (const d of drugs.map(s => s.trim()).filter(Boolean)) {
    const rule = RENAL.find(r => inGroup(d, r.g) && egfr < r.max);
    if (rule) out.push({ sev: rule.sev, title: `${d} · filtración ${Math.round(egfr)}`, text: rule.text });
    const ex = RENAL_EXTRA.find(r => r.words.some(w => norm(d).includes(w)) && egfr < r.max);
    if (ex) out.push({ sev: ex.sev, title: `${d} · filtración ${Math.round(egfr)}`, text: ex.text });
  }
  return out;
}
