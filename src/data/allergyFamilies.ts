/**
 * Familias de remedios para el aviso de alergia. Lista APROBADA por Ariel el 01/01/2027:
 * https://claude.ai/artifact/Hmdp6qobYjLdDvDxZzYYC1 (con sus fuentes). No cambiar sin su aprobación médica.
 * «alternativas» se sumó el mismo día por pedido suyo («los que consideres que se deben sumar»): todo con aviso suave.
 *
 * Cada palabra se compara con el COMIENZO de las palabras del nombre, sin tildes y en minúsculas,
 * así sirve en español y portugués («ciprofloxacin» = ciprofloxacina y ciprofloxacino). Con «$» al final, palabra entera.
 */
const PENICILLINS = ['penicilin', 'amoxicilin', 'ampicilin', 'oxacilin', 'cloxacilin', 'dicloxacilin', 'piperacilin', 'bencilpenicilin', 'benzilpenicilin', 'fenoximetilpenicilin', 'benzetacil', 'amoxil', 'clavulin', 'augmentin', 'tazocin', 'unasyn'];
const AMINOPENICILLINS = ['amoxicilin', 'ampicilin', 'amoxil', 'clavulin', 'augmentin', 'unasyn'];
const CEPHALEXINS = ['cefalexin', 'cefadroxil', 'keflex'];
const CEPHALOSPORINS = [...CEPHALEXINS, 'cefaclor', 'ceclor', 'cefazolin', 'cefalotin', 'cefuroxim', 'cefoxitin', 'cefprozil', 'cefixim', 'cefotaxim', 'ceftriaxon', 'rocefin', 'rocephin', 'ceftazidim', 'cefoperazon', 'cefpodoxim', 'cefdinir', 'cefditoren', 'cefepim', 'ceftarolin', 'ceftolozan'];
const CARBAPENEMS = ['imipenem', 'meropenem', 'ertapenem', 'doripenem'];
const ASPIRIN = ['acetilsalicilic', 'aspirin', 'aas$', 'bayaspirin', 'cardioaspirin', 'somalgin'];
const NSAIDS = ['ibuprofen', 'dexibuprofen', 'advil', 'alivium', 'ibupirac', 'actron', 'diclofenac', 'voltaren', 'cataflam', 'aceclofenac', 'naproxen', 'flanax', 'naprosyn', 'ketoprofen', 'cetoprofen', 'dexketoprofen', 'dexcetoprofen', 'profenid', 'flurbiprofen', 'ketorolac', 'cetorolac', 'toradol', 'toragesic', 'indometacin', 'piroxicam', 'tenoxicam', 'lornoxicam', 'mefenamic'];
const DIPYRONE = ['dipiron', 'metamizol', 'novalgin', 'magnopyrol', 'anador', 'neosaldina', 'dorflex', 'lisador'];
const PYRAZOLONES = [...DIPYRONE, 'fenilbutazon', 'propifenazon', 'isopropilantipirin', 'fenazon'];
const NSAID_ALTERNATIVES = ['paracetamol', 'acetaminofen', 'tylenol', 'tafirol', 'panadol', 'meloxicam', 'nimesulid', 'celecoxib', 'celebra', 'celebrex', 'etoricoxib', 'arcoxia', 'parecoxib'];
const SULFAS = ['sulfametoxazol', 'cotrimoxazol', 'trimetoprim', 'bactrim', 'septrin', 'sulfadiazin', 'sulfadoxin', 'sulfacetamid', 'sulfisoxazol'];
const QUINOLONES = ['ciprofloxacin', 'cipro$', 'levofloxacin', 'levaquin', 'tavanic', 'moxifloxacin', 'avalox', 'avelox', 'ofloxacin', 'norfloxacin', 'gatifloxacin', 'besifloxacin', 'gemifloxacin'];
const MACROLIDES = ['azitromicin', 'zitromax', 'claritromicin', 'klaricid', 'eritromicin', 'espiramicin', 'roxitromicin'];
const AMINOGLYCOSIDES = ['gentamicin', 'garamicin', 'garamycin', 'tobramicin', 'tobrex', 'tobradex', 'amikacin', 'amicacin', 'neomicin', 'nebacetin', 'kanamicin', 'canamicin'];
const ANTICONVULSANTS = ['fenitoin', 'epamin', 'hidantal', 'carbamazepin', 'tegretol', 'oxcarbazepin', 'trileptal', 'fenobarbital', 'gardenal', 'primidon'];
const ACE_INHIBITORS = ['enalapril', 'renitec', 'captopril', 'capoten', 'lisinopril', 'perindopril', 'coversyl', 'ramipril', 'benazepril', 'quinapril', 'fosinopril', 'trandolapril', 'cilazapril'];
const ARBS = ['losartan', 'cozaar', 'valsartan', 'diovan', 'telmisartan', 'irbesartan', 'candesartan', 'olmesartan', 'azilsartan'];
const AMIDES = ['lidocain', 'xylocain', 'xilocain', 'bupivacain', 'levobupivacain', 'ropivacain', 'prilocain', 'mepivacain', 'articain'];
const ESTERS = ['procaina$', 'benzocain', 'tetracain', 'proparacain', 'proximetacain', 'cloroprocain'];
/** Sulfonamidas que no son antibióticos: solo avisan si la reacción a la sulfa fue grave. */
export const NON_ANTIBIOTIC_SULFAS = ['furosemid', 'lasix', 'hidroclorotiazid', 'clortalidon', 'indapamid', 'celecoxib', 'celebra', 'celebrex', 'glibenclamid'];

export interface AllergyFamily {
  id: string;
  /** Cómo se nombra la familia entera en la ficha («sulfas», «AINE»). Así escrita, avisa fuerte con todos los de `members`. */
  className: string[];
  members: string[];
  /** Remedios que avisan, además del mismo de la alergia. */
  strong: string[];
  soft: string[];
}

const LOCAL = ['anestesico local', 'anestesicos local', 'anestesicos locais', 'anestesia local'];
const BETALACTAMS = ['betalactam', 'beta lactam'];

export const ALLERGY_FAMILIES: AllergyFamily[] = [
  { id: 'penicilinas', className: BETALACTAMS, members: PENICILLINS, strong: [...PENICILLINS, ...CEPHALEXINS, 'cefaclor', 'ceclor'], soft: [...CEPHALOSPORINS, ...CARBAPENEMS] },
  { id: 'cefalosporinas', className: ['cefalosporin', ...BETALACTAMS], members: CEPHALOSPORINS, strong: CEPHALOSPORINS, soft: [...PENICILLINS, ...CARBAPENEMS] },
  { id: 'cefalexina', className: [], members: CEPHALEXINS, strong: AMINOPENICILLINS, soft: [] },
  { id: 'aine', className: ['aine$', 'aines$', 'antiinflamatori', 'anti inflamatori'], members: [...NSAIDS, ...ASPIRIN], strong: [...NSAIDS, ...ASPIRIN], soft: [...NSAID_ALTERNATIVES, ...DIPYRONE] },
  { id: 'alternativas', className: ['coxib$', 'coxibs$', 'coxibe$', 'coxibes$'], members: NSAID_ALTERNATIVES, strong: [], soft: [...NSAID_ALTERNATIVES, ...NSAIDS, ...ASPIRIN, ...DIPYRONE] },
  { id: 'pirazolonas', className: ['pirazolon'], members: PYRAZOLONES, strong: PYRAZOLONES, soft: [...NSAIDS, ...ASPIRIN] },
  { id: 'sulfas', className: ['sulfa$', 'sulfas$', 'sulfamida', 'sulfonamida'], members: SULFAS, strong: [...SULFAS, 'sulfasalazin', 'azulfin'], soft: ['dapson'] },
  { id: 'quinolonas', className: ['quinolona', 'fluoroquinolona'], members: QUINOLONES, strong: QUINOLONES, soft: [] },
  { id: 'macrolidos', className: ['macrolid'], members: MACROLIDES, strong: [], soft: MACROLIDES },
  { id: 'aminoglucosidos', className: ['aminoglucosid', 'aminoglicosid'], members: AMINOGLYCOSIDES, strong: AMINOGLYCOSIDES, soft: ['estreptomicin'] },
  { id: 'anticonvulsivantes', className: ['anticonvulsivantes aromatic', 'anticonvulsivante aromatic'], members: ANTICONVULSANTS, strong: ANTICONVULSANTS, soft: ['lamotrigin', 'lamictal'] },
  { id: 'ieca', className: ['ieca$', 'iecas$', 'inhibidores de la eca', 'inibidores da eca', 'inhibidor de la eca', 'inibidor da eca'], members: ACE_INHIBITORS, strong: [...ACE_INHIBITORS, 'sacubitril', 'entresto'], soft: ARBS },
  { id: 'amidas', className: LOCAL, members: AMIDES, strong: [], soft: AMIDES },
  { id: 'esteres', className: LOCAL, members: ESTERS, strong: ESTERS, soft: [] },
];
