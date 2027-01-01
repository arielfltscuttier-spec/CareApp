/**
 * Ficha de estética (rellenos con ácido hialurónico, toxina botulínica y otros procedimientos).
 * Se guarda dentro del paciente (`Patient.aesthetic`) y se imprime en español o portugués.
 * La imagen de la cara sale en blanco: el profesional la marca a mano y después sube la foto.
 */

export type AestheticLang = 'es' | 'pt';
export type YesNo = 'si' | 'no' | '';

export interface AestheticPayment {
  id: string;
  date: string;       // aaaa-mm-dd
  amount: string;     // texto libre con moneda (ej. "R$ 1.200" o "Gs. 800.000")
  method: string;     // efectivo, tarjeta, PIX, transferencia…
  receivedBy: string;
}

export interface FillerRow { region: string; product: string; volume: string; lot?: string }

/** Punto marcado en pantalla sobre el rostro o el cuerpo (x, y en % de la imagen de esa vista). */
export type FacePointKind = 'toxina' | 'relleno' | 'otro';
export interface FacePoint {
  id: string;
  view?: string;     // rostro-frente, sonrisa-der, fruncido-izq, cuerpo-espalda… (sin dato = rostro-frente)
  x: number;
  y: number;
  kind: FacePointKind;
  product: string;   // marca o producto (Botox, Juvederm Voluma…)
  dose: string;      // unidades (toxina) o ml (relleno)
  lot: string;       // lote del producto
  zone?: string;     // zona de la guía (Frente, Patas de gallo, Surco nasogeniano…)
}
export interface ToxinRow { region: string; units: string }

/** Retoque de una aplicación (por ejemplo, a los 15 días). No es la próxima aplicación. */
export interface TouchUp {
  id: string;
  date: string;      // aaaa-mm-dd
  done: boolean;     // false = previsto, true = ya se hizo
  dose?: string;     // unidades o ml, texto libre
  lot?: string;
  notes?: string;    // zona o detalle
}

export interface AestheticRecord {
  id: string;
  date: string;                 // aaaa-mm-dd (fecha de la ficha)
  placeId?: string;             // lugar donde se atendió ('personal' o id del membrete)
  lang: AestheticLang;
  course?: string;              // "Curso" (cuando se atiende en un curso / capacitación)
  address?: string;
  email?: string;
  doc2?: string;                // segundo documento (CPF en Brasil)
  complaint?: string;           // queja principal / motivo
  plan: string[];               // procedimientos planificados (hasta 8)
  payments: AestheticPayment[];
  fillerDate?: string;
  filler: FillerRow[];
  toxinDate?: string;
  toxinBrand?: string;
  toxin: ToxinRow[];
  toxinLot?: string;
  touchUps?: TouchUp[];
  nextMonths?: number;           // próxima aplicación: meses desde el último retoque hecho (o desde la aplicación)
  nextDate?: string;             // próxima aplicación con fecha elegida a mano (manda sobre nextMonths)
  points?: FacePoint[];          // marcas hechas en pantalla sobre la cara
  anamnesis: Record<string, { a: YesNo; d: string }>;
  notes?: string;
  signature?: { img: string; at: string }; // firma del paciente hecha en pantalla (consentimiento)
  createdAt: string;
  editedAt: string;
  deleted?: boolean;
}

export const FILLER_REGIONS: Array<[string, string]> = [
  // [español, portugués]
  ['Malar', 'Malar'],
  ['Surco nasogeniano', 'Sulco nasogeniano'],
  ['Labios', 'Lábios'],
  ['Ángulo mandibular', 'Ângulo da mandíbula'],
  ['Contorno mandibular', 'Contorno da mandíbula'],
  ['Mentón', 'Mento'],
  ['Ojeras', 'Olheira'],
  ['Líneas de marioneta', 'Linhas de marionete'],
  ['Rejuvenecimiento facial puntual', 'Rejuvenescimento facial pontual'],
  ['Full face', 'Full face'],
];

export const TOXIN_REGIONS: Array<[string, string]> = [
  ['M. frontal', 'M. frontal'],
  ['M. prócer', 'M. prócero'],
  ['M. corrugador de la ceja', 'M. corrugador do supercílio'],
  ['M. orbicular del ojo', 'M. orbicular do olho'],
  ['M. nasal', 'M. nasal'],
  ['M. elevador del labio superior', 'M. levantador do lábio superior'],
  ['M. orbicular de la boca', 'M. orbicular da boca'],
  ['M. depresor del labio inferior', 'M. depressor do lábio inferior'],
  ['M. mentoniano', 'M. mentual'],
];

/** Preguntas de la anamnesis estética: [clave, español, portugués, ¿pide detalle?] */
export const AESTHETIC_QUESTIONS: Array<[string, string, string, boolean]> = [
  ['tratamiento', '¿Está en tratamiento médico? ¿Cuál?', 'Está em tratamento médico? Qual?', true],
  ['anestGeneral', '¿Recibió anestesia general alguna vez?', 'Já se submeteu a anestesia geral?', false],
  ['cirugias', '¿Tuvo alguna cirugía? ¿Cuál?', 'Já se submeteu a alguma cirurgia? Qual?', true],
  ['anestDental', '¿Recibió anestesia odontológica?', 'Já se submeteu a anestesia odontológica?', false],
  ['reaccionAnest', '¿Tuvo alguna reacción alérgica con la anestesia?', 'Já apresentou alguma reação alérgica durante a anestesia?', true],
  ['alergiaMed', '¿Es alérgico/a a algún medicamento? ¿Cuál?', 'Possui alergia a algum tipo de medicamento? Qual?', true],
  ['alergiaAlim', '¿Es alérgico/a a algún alimento? ¿Cuál?', 'Possui alergia a algum tipo de alimento? Qual?', true],
  ['cardio', '¿Tiene alguna enfermedad del corazón?', 'Possui alguma alteração cardiológica?', true],
  ['hta', '¿Toma medicación para la presión arterial? ¿Cuál?', 'Toma algum medicamento para a pressão arterial? Qual?', true],
  ['protesis', '¿Tiene alguna prótesis cardíaca (válvula, marcapasos)?', 'Possui alguma prótese cardíaca?', true],
  ['diabetes', '¿Es diabético/a?', 'É diabético(a)?', true],
  ['convulsiones', '¿Tiene convulsiones o epilepsia?', 'Tem convulsões ou epilepsia?', false],
  ['renal', '¿Tiene alguna enfermedad renal? ¿Cuál?', 'Tem alguma disfunção renal? Qual?', true],
  ['coagulacion', '¿Tiene problemas de coagulación o toma anticoagulantes?', 'Tem problemas de coagulação sanguínea?', true],
  ['embarazo', '¿Está embarazada o amamantando?', 'Está grávida ou lactante?', false],
  ['herpes', '¿Tuvo herpes labial o infección en la piel de la zona?', 'Já teve herpes labial ou infecção na pele da região?', false],
  ['queloide', '¿Tiene tendencia a cicatrices gruesas (queloides)?', 'Tem tendência a cicatrizes hipertróficas (queloides)?', false],
  ['previos', '¿Se hizo antes rellenos, toxina u otros procedimientos estéticos? ¿Cuándo?', 'Já fez preenchimentos, toxina ou outros procedimentos estéticos? Quando?', true],
];

export const AESTHETIC_TEXT = {
  es: {
    title: 'Ficha del paciente', course: 'Curso', name: 'Nombre', date: 'Fecha', address: 'Dirección', birth: 'Fecha de nacimiento',
    gender: 'Sexo', phone: 'Teléfono', email: 'E-mail', doc1: 'C.I. / Documento', doc2: 'Otro documento', complaint: 'Motivo / queja principal',
    plan: 'Planificación y procedimientos a realizar', budget: 'Presupuesto y forma de pago', amount: 'Valor', method: 'Forma de pago',
    receivedBy: 'Recibido por', initials: 'Firma del paciente', clinical: 'Procedimiento clínico (marcar a mano)',
    filler: 'Relleno con ácido hialurónico', applied: 'Fecha de aplicación', region: 'Región tratada', product: 'Producto', volume: 'Volumen inyectado',
    label: 'Etiqueta del relleno', toxin: 'Toxina botulínica', brand: 'Marca', units: 'Unidades', total: 'Total de unidades', notes: 'Observaciones', touchUp: 'Retoque', planned: 'previsto', done: 'hecho', next: 'Próxima aplicación',
    anamnesis: 'Anamnesis', yes: 'Sí', no: 'No', consent: 'Consentimiento libre e informado', patientName: 'Nombre del paciente', idNumber: 'Documento N°',
    signature: 'Firma', revoke: 'Revocación del consentimiento', page: 'hoja',
    revokeText: 'Revoco el consentimiento dado el día ______________ y declaro que no deseo continuar con el tratamiento propuesto, que doy por finalizado en esta fecha: ______________.',
    female: 'Femenino', male: 'Masculino', other: 'Otro',
  },
  pt: {
    title: 'Ficha do paciente', course: 'Curso', name: 'Nome', date: 'Data', address: 'Endereço', birth: 'Data de nascimento',
    gender: 'Gênero', phone: 'Telefone', email: 'E-mail', doc1: 'RG / Documento', doc2: 'CPF', complaint: 'Queixa principal',
    plan: 'Planejamento e procedimentos que serão realizados', budget: 'Orçamento e forma de pagamento', amount: 'Valor', method: 'Forma de pgto.',
    receivedBy: 'Recebido por', initials: 'Rubrica paciente', clinical: 'Procedimento clínico (marcar à mão)',
    filler: 'Preenchimento com ácido hialurônico', applied: 'Data de aplicação', region: 'Região tratada', product: 'Produto', volume: 'Volume injetado',
    label: 'Etiqueta preenchedor', toxin: 'Toxina botulínica', brand: 'Marca', units: 'Unidades', total: 'Total de unidades', notes: 'Observações', touchUp: 'Retoque', planned: 'previsto', done: 'feito', next: 'Próxima aplicação',
    anamnesis: 'Anamnese', yes: 'Sim', no: 'Não', consent: 'Termo de consentimento livre e esclarecido', patientName: 'Nome do paciente', idNumber: 'Identidade n°',
    signature: 'Assinatura', revoke: 'Revogação do consentimento', page: 'folha',
    revokeText: 'Revogo o consentimento prestado no dia ______________ e afirmo que não desejo prosseguir no tratamento que me foi proposto, que dou como finalizado nesta data: ______________.',
    female: 'Feminino', male: 'Masculino', other: 'Outro',
  },
} as const;

/** Texto del consentimiento (redacción propia de Vitafolio; el profesional debe revisarlo según su país). */
export const AESTHETIC_CONSENT: Record<AestheticLang, string[]> = {
  es: [
    'El/la profesional me explicó los procedimientos planificados (aplicación de toxina botulínica tipo A y/o relleno facial con ácido hialurónico), en qué consisten, qué resultados se buscan y qué alternativas existen. Pude hacer preguntas y fueron respondidas.',
    'Entiendo que después de la toxina botulínica pueden aparecer enrojecimiento, pequeñas elevaciones o hinchazón en los puntos de aplicación, moretones, dolor de cabeza, asimetría o caída transitoria del párpado o de la ceja. Estos efectos suelen ser pasajeros. El efecto empieza a notarse en 2 a 7 días y dura en promedio de 4 a 6 meses, según la dosis, la zona y cada persona.',
    'Entiendo que después del relleno con ácido hialurónico pueden aparecer enrojecimiento, hinchazón, picazón, dolor, moretones, sensación de producto palpable, nódulos o cambios de color en la zona. Con menor frecuencia se describen infecciones, reacciones alérgicas inmediatas o tardías, granulomas y la inyección accidental dentro de un vaso sanguíneo, que puede dañar la piel o, muy raramente, la visión, y que requiere atención inmediata.',
    'Me informaron que no deben realizarse estos procedimientos en caso de embarazo o lactancia, infección o herpes activo en la zona, alergia conocida a los componentes, ni en otras situaciones que el/la profesional considere de riesgo. Declaro que la información que di en la anamnesis es verdadera y completa.',
    'Sé que la medicina no es una ciencia exacta y que no se puede garantizar un resultado determinado. Me comprometo a seguir las indicaciones posteriores al procedimiento y a avisar de inmediato si aparece dolor intenso, palidez o cambio de color de la piel, o alteraciones de la visión.',
    'Autorizo que me tomen fotografías antes, durante y después del procedimiento para mi historia clínica. Su uso con otros fines (docencia, publicaciones o redes sociales) solo podrá hacerse con mi autorización aparte y sin que se me pueda identificar, salvo que yo lo acepte expresamente.',
    'Habiendo leído y comprendido todo lo anterior, autorizo al/la profesional a realizar los procedimientos descritos.',
  ],
  pt: [
    'O(a) profissional me explicou os procedimentos planejados (aplicação de toxina botulínica tipo A e/ou preenchimento facial com ácido hialurônico), em que consistem, quais resultados se buscam e quais alternativas existem. Pude fazer perguntas e elas foram respondidas.',
    'Entendo que após a toxina botulínica podem ocorrer vermelhidão, pequenas elevações ou inchaço nos pontos de aplicação, hematomas, dor de cabeça, assimetria ou queda transitória da pálpebra ou da sobrancelha. Esses efeitos costumam ser passageiros. O efeito começa a ser notado em 2 a 7 dias e dura em média de 4 a 6 meses, conforme a dose, a região e cada pessoa.',
    'Entendo que após o preenchimento com ácido hialurônico podem ocorrer vermelhidão, inchaço, coceira, dor, hematomas, sensação de produto palpável, nódulos ou alterações de cor na região. Com menor frequência são descritas infecções, reações alérgicas imediatas ou tardias, granulomas e a injeção acidental dentro de um vaso sanguíneo, que pode causar dano à pele ou, muito raramente, à visão, e que exige atendimento imediato.',
    'Fui informado(a) de que esses procedimentos não devem ser realizados em caso de gravidez ou amamentação, infecção ou herpes ativo na região, alergia conhecida aos componentes, nem em outras situações que o(a) profissional considere de risco. Declaro que as informações que dei na anamnese são verdadeiras e completas.',
    'Sei que a medicina não é uma ciência exata e que não é possível garantir um resultado determinado. Comprometo-me a seguir as orientações após o procedimento e a avisar imediatamente se surgir dor intensa, palidez ou mudança de cor da pele, ou alterações da visão.',
    'Autorizo que sejam feitas fotografias antes, durante e depois do procedimento para o meu prontuário. O uso para outros fins (ensino, publicações ou redes sociais) só poderá ser feito com minha autorização à parte e sem que eu possa ser identificado(a), salvo se eu aceitar expressamente.',
    'Tendo lido e compreendido tudo o que foi exposto acima, autorizo o(a) profissional a realizar os procedimentos descritos.',
  ],
};
