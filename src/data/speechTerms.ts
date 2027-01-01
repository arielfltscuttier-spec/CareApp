/**
 * Palabras médicas que el reconocimiento de voz suele escribir mal. Se mandan como pista
 * (menos de 100: con más, algunos servicios cobran un mínimo por pedido). No llevan datos de pacientes.
 */
const ES = [
  'enalapril', 'losartán', 'valsartán', 'amlodipina', 'carvedilol', 'bisoprolol', 'atenolol', 'furosemida', 'espironolactona', 'hidroclorotiazida',
  'metformina', 'glibenclamida', 'gliclazida', 'empagliflozina', 'dapagliflozina', 'sitagliptina', 'semaglutida', 'tirzepatida', 'insulina glargina', 'insulina NPH',
  'atorvastatina', 'rosuvastatina', 'clopidogrel', 'ácido acetilsalicílico', 'rivaroxabán', 'apixabán', 'warfarina', 'enoxaparina', 'levotiroxina', 'prednisona',
  'dexametasona', 'hidrocortisona', 'amoxicilina clavulánico', 'azitromicina', 'ceftriaxona', 'cefalexina', 'ciprofloxacina', 'levofloxacina', 'piperacilina tazobactam', 'vancomicina',
  'meropenem', 'metronidazol', 'nitrofurantoína', 'omeprazol', 'pantoprazol', 'domperidona', 'ondansetrón', 'paracetamol', 'ibuprofeno', 'ketorolac',
  'tramadol', 'salbutamol', 'budesonida formoterol', 'loratadina', 'sertralina', 'clonazepam', 'pregabalina', 'alopurinol',
  'hemograma', 'creatinina', 'glucemia', 'hemoglobina glicosilada', 'troponina', 'transaminasas', 'proteína C reactiva', 'procalcitonina', 'ecocardiograma', 'electrocardiograma',
  'disnea', 'ortopnea', 'odinofagia', 'epigastralgia', 'hematuria', 'disuria', 'polaquiuria', 'melena', 'cefalea', 'lipotimia', 'parestesias',
  'crepitantes', 'sibilancias', 'murmullo vesicular', 'Blumberg', 'Murphy', 'Glasgow', 'hepatomegalia', 'esplenomegalia', 'edema', 'cianosis',
  'dengue', 'chikungunya', 'leishmaniasis', 'EPOC', 'fibrilación auricular', 'dislipidemia', 'hipotiroidismo',
];
const PT = [
  'enalapril', 'losartana', 'valsartana', 'anlodipino', 'carvedilol', 'bisoprolol', 'atenolol', 'furosemida', 'espironolactona', 'hidroclorotiazida',
  'metformina', 'glibenclamida', 'gliclazida', 'empagliflozina', 'dapagliflozina', 'sitagliptina', 'semaglutida', 'tirzepatida', 'insulina glargina', 'insulina NPH',
  'atorvastatina', 'rosuvastatina', 'clopidogrel', 'ácido acetilsalicílico', 'rivaroxabana', 'apixabana', 'varfarina', 'enoxaparina', 'levotiroxina', 'prednisona',
  'dexametasona', 'hidrocortisona', 'amoxicilina clavulanato', 'azitromicina', 'ceftriaxona', 'cefalexina', 'ciprofloxacino', 'levofloxacino', 'piperacilina tazobactam', 'vancomicina',
  'meropeném', 'metronidazol', 'nitrofurantoína', 'omeprazol', 'pantoprazol', 'domperidona', 'ondansetrona', 'dipirona', 'paracetamol', 'ibuprofeno',
  'tramadol', 'salbutamol', 'budesonida formoterol', 'loratadina', 'sertralina', 'clonazepam', 'pregabalina', 'alopurinol',
  'hemograma', 'creatinina', 'glicemia', 'hemoglobina glicada', 'troponina', 'transaminases', 'proteína C reativa', 'ecocardiograma', 'eletrocardiograma',
  'dispneia', 'ortopneia', 'odinofagia', 'epigastralgia', 'hematúria', 'disúria', 'polaciúria', 'melena', 'cefaleia', 'parestesias',
  'crepitações', 'sibilos', 'murmúrio vesicular', 'Blumberg', 'Murphy', 'Glasgow', 'hepatomegalia', 'esplenomegalia', 'edema', 'cianose',
  'dengue', 'chikungunya', 'leishmaniose', 'DPOC', 'fibrilação atrial', 'dislipidemia', 'hipotireoidismo',
];
export const speechTerms = (pt: boolean): string[] => (pt ? PT : ES);
