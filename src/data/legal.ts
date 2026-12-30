/**
 * Textos legales de Vitafolio (Paraguay y Brasil), en español y portugués.
 *
 * BORRADOR: falta que un abogado los revise y que Ariel complete los datos entre [corchetes] de LEGAL_INFO.
 * Si cambia algo importante del texto, subir LEGAL_VERSION: la app vuelve a pedir la aceptación.
 */
export const LEGAL_VERSION = '2026-12-30';

/** Datos del responsable. Es el único lugar donde hay que completarlos. */
export const LEGAL_INFO = {
  owner: '[RAZÓN SOCIAL / NOMBRE]',
  taxId: '[RUC / DOCUMENTO]',
  address: '[DIRECCIÓN]',
  contact: '[CORREO DE CONTACTO]',
  effective: '[FECHA DE VIGENCIA]',
};

export type LegalDocId = 'privacidad' | 'terminos' | 'paciente';
export interface LegalDoc { title: string; intro: string; sections: Array<{ h: string; items: string[] }> }

/** Constancia de aceptación del médico (se guarda en su configuración y viaja a sus equipos). */
export interface LegalAcceptance { version: string; at: string; lang: 'es' | 'pt' }

const i = LEGAL_INFO;

const es: Record<LegalDocId, LegalDoc> = {
  privacidad: {
    title: 'Política de privacidad',
    intro: 'Explica qué datos usa Vitafolio, dónde quedan y quién puede verlos. Vale para Paraguay y Brasil.',
    sections: [
      { h: '1. Quién responde', items: [
        `Vitafolio es de ${i.owner}, ${i.taxId}, ${i.address}. Contacto: ${i.contact}.`,
        'Los datos de los pacientes son responsabilidad del médico que los carga: él decide qué guarda y para qué. Vitafolio le da la herramienta.',
        'De los datos de la cuenta del médico (correo, suscripción y mensajes de ayuda) responde Vitafolio.',
      ] },
      { h: '2. Datos de los pacientes', items: [
        'Son los que carga el médico: identificación, contacto, historia clínica, estudios, fotos y cobros. Incluyen datos de salud y pueden ser de menores de edad.',
        'Se guardan en el equipo del médico y en su propio Google Drive. Vitafolio no los guarda en sus servidores y el administrador no puede verlos.',
        'Si el médico tiene secretaria, ella ve la agenda, los datos personales y los cobros. No ve la historia clínica.',
        'Si el médico manda un documento por WhatsApp con enlace, el PDF queda en su Drive y puede abrirlo quien tenga el enlace.',
      ] },
      { h: '3. Datos del médico', items: [
        'En los servidores de Vitafolio (Cloudflare) se guardan: correo de Google, tipo de cuenta, fechas, cantidad de pacientes (solo el número) y cantidad de pedidos diarios a la IA.',
        'Si escribe desde Ayuda, también se guardan su mensaje, nombre, especialidad y tipo de equipo.',
        'Se usan para dar el servicio, controlar la prueba y la suscripción, y responder consultas. No se venden ni se usan para publicidad.',
      ] },
      { h: '4. Permisos de Google', items: [
        'Vitafolio pide su correo y acceso a su carpeta privada de la app y a los archivos que la app crea o usted elige. No ve el resto de su Drive.',
        'El uso de los datos recibidos de Google cumple la Política de datos del usuario de los servicios API de Google, incluidos los requisitos de uso limitado.',
      ] },
      { h: '5. Inteligencia artificial (opcional)', items: [
        'Solo se envían datos cuando el médico usa una función de IA. Van al proveedor que él elija: Google (Gemini), Anthropic (Claude), OpenAI (ChatGPT) o ElevenLabs (audio).',
        'El texto de la ficha se envía con edad y sexo, sin los campos de nombre, documento ni teléfono. Lo que se escribe o dicta libremente, las fotos, los PDF y los audios pueden contener esos datos.',
        'La "IA del programa" pasa por el servidor de Vitafolio hacia Google. El servidor no guarda el contenido.',
        'Cada proveedor aplica sus propias condiciones. Con una clave gratuita de Google, Google puede usar lo enviado para mejorar sus productos: no la use con pacientes.',
      ] },
      { h: '6. Cookies y otros servicios', items: [
        'Vitafolio no usa cookies de analítica ni de publicidad. Usa el almacenamiento del navegador solo para funcionar: sesión, preferencias y copia de sus datos.',
        'Google puede usar sus propias cookies al iniciar sesión. Las letras de la app se cargan desde Google Fonts, que recibe la dirección IP del equipo.',
        'WhatsApp y las videollamadas (Jitsi o Google Meet) son servicios externos con sus propias políticas.',
      ] },
      { h: '7. Datos fuera del país', items: [
        'Google, Cloudflare y los proveedores de IA pueden guardar o procesar datos en otros países, incluido Estados Unidos.',
      ] },
      { h: '8. Cuánto tiempo se guardan', items: [
        'Las historias clínicas, el tiempo que decida el médico según la ley de su país. En Brasil, el mínimo es de 20 años desde el último registro (Ley 13.787/2018).',
        'Los datos de la cuenta, mientras esté activa y hasta [PLAZO] después de cerrarla. La cuenta diaria de pedidos a la IA, 2 días.',
      ] },
      { h: '9. Seguridad', items: [
        'La conexión va cifrada y cada médico entra con su cuenta de Google. La app puede pedir huella o PIN y lleva un registro de accesos.',
        'La copia guardada en el equipo no lleva un cifrado propio de Vitafolio. Use clave en el equipo y no deje la sesión abierta en una PC compartida.',
      ] },
      { h: '10. Sus derechos', items: [
        'Puede pedir acceso, corrección, copia o eliminación de sus datos, oponerse a un uso y retirar su consentimiento.',
        'Si es paciente, pídalo a su médico, que es quien tiene su historia clínica. La ley puede obligarlo a conservarla.',
        `Si es médico, escriba a ${i.contact}. Respondemos en [PLAZO DE RESPUESTA].`,
        'En Brasil puede reclamar ante la ANPD (Ley 13.709/2018, LGPD). En Paraguay, la Ley 7593/2025 prevé una Agencia Nacional de Protección de Datos Personales y empieza a regir a fines de 2027.',
      ] },
      { h: '11. Incidentes y cambios', items: [
        'Si un incidente de seguridad pone en riesgo sus datos, avisaremos a los afectados y a la autoridad según la ley.',
        `Si esta política cambia en algo importante, la app le pedirá aceptarla de nuevo. Vigente desde: ${i.effective}.`,
      ] },
    ],
  },
  terminos: {
    title: 'Términos y condiciones',
    intro: 'Condiciones para usar Vitafolio. Al aceptar, confirma que las leyó.',
    sections: [
      { h: '1. El servicio', items: [
        `Vitafolio es una aplicación para llevar la historia clínica, la agenda, los documentos y los cobros de un consultorio. La ofrece ${i.owner}, ${i.taxId}.`,
        'Es para médicos y profesionales de la salud habilitados, y para las secretarias que ellos autoricen. No es para uso directo de pacientes ni para emergencias.',
      ] },
      { h: '2. La decisión es del médico', items: [
        'La inteligencia artificial, las calculadoras, las alertas de interacciones y los puntajes son herramientas de apoyo. Pueden equivocarse o estar incompletos.',
        'No sustituyen el criterio médico. El médico revisa cada resultado antes de usarlo y responde por el diagnóstico, la receta y el tratamiento.',
        'En Brasil, la Resolución CFM 2.454/2026 pide, entre otras cosas, registrar en la historia clínica el uso de IA como apoyo e informar al paciente cuando sea relevante.',
      ] },
      { h: '3. Lo que le toca al médico', items: [
        'Tener una base legal para guardar los datos de sus pacientes y pedir su consentimiento cuando haga falta.',
        'Cuidar su cuenta de Google, sus equipos y sus claves de IA, y dar acceso solo a quien corresponda.',
        'Descargar respaldos con regularidad y revisar que sus datos se sincronicen.',
        'No usar Vitafolio para fines ilegales ni intentar entrar a datos de otros.',
      ] },
      { h: '4. Prueba gratis', items: [
        'Dura 7 días o hasta 35 pacientes, lo que ocurra primero. No pide tarjeta.',
        'Al terminar, puede ver, imprimir y descargar lo que cargó. Para agregar datos nuevos hace falta suscribirse.',
      ] },
      { h: '5. Suscripción', items: [
        'El precio, la moneda, la forma de pago y los impuestos se muestran antes de contratar: [PRECIO Y FORMA DE PAGO].',
        'Un cambio de precio se avisa con [PLAZO] de anticipación y no afecta lo ya pagado.',
        'Los proveedores de IA que use con su propia clave le cobran aparte.',
      ] },
      { h: '6. Cancelación', items: [
        `Puede cancelar cuando quiera escribiendo a ${i.contact}. Sigue activa hasta el final del período pagado.`,
        'Devoluciones: [POLÍTICA DE DEVOLUCIÓN]. Se respetan los derechos de arrepentimiento que le dé la ley de su país.',
        'Después de cancelar conserva sus datos en su Drive y puede verlos y descargarlos.',
        'Podemos suspender una cuenta por falta de pago o uso indebido. No borramos los datos que están en su Drive.',
      ] },
      { h: '7. Funcionamiento y responsabilidad', items: [
        'Trabajamos para que Vitafolio funcione siempre, pero puede haber cortes o fallas, propios o de Google, Cloudflare y los proveedores de IA.',
        'Nada en estos términos limita los derechos que la ley no permite limitar. [LÍMITE DE RESPONSABILIDAD A DEFINIR CON EL ABOGADO].',
      ] },
      { h: '8. Propiedad', items: [
        'Los datos que carga son suyos y de sus pacientes. El programa, el nombre y el logo son de Vitafolio.',
      ] },
      { h: '9. Cambios y ley aplicable', items: [
        'Si estos términos cambian en algo importante, la app le pedirá aceptarlos de nuevo.',
        `Ley y tribunales: [A DEFINIR CON EL ABOGADO: PARAGUAY / BRASIL]. Vigente desde: ${i.effective}.`,
      ] },
    ],
  },
  paciente: {
    title: 'Aviso de privacidad para el paciente',
    intro: 'Qué pasa con lo que escribe en esta ficha.',
    sections: [
      { h: 'Quién recibe sus datos', items: [
        'Los recibe el médico o consultorio que le mandó este enlace o le dio este equipo. Él responde por su historia clínica.',
        'Vitafolio es el programa que usa. No recibe ni guarda esta ficha en sus servidores.',
      ] },
      { h: 'Para qué se usan', items: [
        'Para atenderlo y completar su historia clínica. No se usan para publicidad.',
        'Su enfermedad, alergias, remedios y cirugías son datos de salud, que la ley protege especialmente.',
        'Llenar la ficha es voluntario. Puede dejar en blanco lo que no quiera contestar y decírselo al médico en la consulta.',
      ] },
      { h: 'Por dónde pasan', items: [
        'Si la llena en su celular, sus respuestas van en el mensaje de WhatsApp que usted envía al médico.',
        'El médico las guarda en su equipo y en su Google Drive. Google puede guardar datos en otros países.',
        'El médico puede usar inteligencia artificial como apoyo. Pregúntele si quiere saber más o si no está de acuerdo.',
      ] },
      { h: 'Niños y adolescentes', items: [
        'Si el paciente es menor de edad, la ficha la completa y acepta su madre, padre o responsable legal.',
      ] },
      { h: 'Sus derechos', items: [
        'Puede pedirle al médico ver, corregir o recibir una copia de sus datos, y retirar este consentimiento. La ley puede obligarlo a conservar la historia clínica.',
        'En Brasil también puede reclamar ante la ANPD (LGPD, Ley 13.709/2018). En Paraguay, la Ley 7593/2025 protege estos datos y rige por completo desde fines de 2027.',
      ] },
    ],
  },
};

const pt: Record<LegalDocId, LegalDoc> = {
  privacidad: {
    title: 'Política de privacidade',
    intro: 'Explica quais dados o Vitafolio usa, onde ficam e quem pode vê-los. Vale para o Paraguai e o Brasil.',
    sections: [
      { h: '1. Quem responde', items: [
        `O Vitafolio é operado por ${i.owner}, ${i.taxId}, ${i.address}. Contato: ${i.contact}.`,
        'O médico que registra os dados dos pacientes é o controlador: ele decide o que guarda e para quê. O Vitafolio fornece a ferramenta.',
        'Pelos dados da conta do médico (e-mail, assinatura e mensagens de ajuda) responde o Vitafolio.',
      ] },
      { h: '2. Dados dos pacientes', items: [
        'São os que o médico registra: identificação, contato, prontuário, exames, fotos e cobranças. Incluem dados de saúde e podem ser de menores de idade.',
        'Ficam no aparelho do médico e no Google Drive dele. O Vitafolio não os guarda em seus servidores e o administrador não pode vê-los.',
        'Se o médico tiver secretária, ela vê a agenda, os dados pessoais e as cobranças. Não vê o prontuário.',
        'Se o médico enviar um documento por WhatsApp com link, o PDF fica no Drive dele e pode ser aberto por quem tiver o link.',
      ] },
      { h: '3. Dados do médico', items: [
        'Nos servidores do Vitafolio (Cloudflare) ficam: e-mail do Google, tipo de conta, datas, quantidade de pacientes (só o número) e quantidade de pedidos diários à IA.',
        'Se escrever pela Ajuda, também ficam sua mensagem, nome, especialidade e tipo de aparelho.',
        'São usados para prestar o serviço, controlar o teste e a assinatura e responder dúvidas. Não são vendidos nem usados para publicidade.',
      ] },
      { h: '4. Permissões do Google', items: [
        'O Vitafolio pede seu e-mail e acesso à pasta privada do app e aos arquivos que o app cria ou que você escolhe. Não vê o resto do seu Drive.',
        'O uso dos dados recebidos do Google segue a Política de dados do usuário dos serviços de API do Google, incluindo os requisitos de uso limitado.',
      ] },
      { h: '5. Inteligência artificial (opcional)', items: [
        'Só são enviados dados quando o médico usa uma função de IA. Vão para o provedor que ele escolher: Google (Gemini), Anthropic (Claude), OpenAI (ChatGPT) ou ElevenLabs (áudio).',
        'O texto da ficha é enviado com idade e sexo, sem os campos de nome, documento e telefone. O que se escreve ou dita livremente, as fotos, os PDFs e os áudios podem conter esses dados.',
        'A "IA do programa" passa pelo servidor do Vitafolio até o Google. O servidor não guarda o conteúdo.',
        'Cada provedor aplica suas próprias condições. Com uma chave gratuita do Google, o Google pode usar o que foi enviado para melhorar seus produtos: não a use com pacientes.',
      ] },
      { h: '6. Cookies e outros serviços', items: [
        'O Vitafolio não usa cookies de análise nem de publicidade. Usa o armazenamento do navegador só para funcionar: sessão, preferências e cópia dos seus dados.',
        'O Google pode usar cookies próprios no login. As fontes do app são carregadas do Google Fonts, que recebe o endereço IP do aparelho.',
        'WhatsApp e as chamadas de vídeo (Jitsi ou Google Meet) são serviços externos com políticas próprias.',
      ] },
      { h: '7. Dados fora do país', items: [
        'Google, Cloudflare e os provedores de IA podem guardar ou tratar dados em outros países, inclusive nos Estados Unidos.',
      ] },
      { h: '8. Por quanto tempo ficam guardados', items: [
        'Os prontuários, pelo tempo que o médico decidir conforme a lei do seu país. No Brasil, o mínimo é de 20 anos a partir do último registro (Lei 13.787/2018).',
        'Os dados da conta, enquanto ela estiver ativa e até [PRAZO] depois de encerrada. A contagem diária de pedidos à IA, 2 dias.',
      ] },
      { h: '9. Segurança', items: [
        'A conexão é criptografada e cada médico entra com sua conta do Google. O app pode pedir digital ou PIN e mantém um registro de acessos.',
        'A cópia guardada no aparelho não tem criptografia própria do Vitafolio. Use senha no aparelho e não deixe a sessão aberta em um PC compartilhado.',
      ] },
      { h: '10. Seus direitos', items: [
        'Você pode pedir acesso, correção, cópia ou eliminação dos seus dados, opor-se a um uso e retirar seu consentimento.',
        'Se for paciente, peça ao seu médico, que é quem tem seu prontuário. A lei pode obrigá-lo a conservá-lo.',
        `Se for médico, escreva para ${i.contact}. Respondemos em [PRAZO DE RESPOSTA].`,
        'No Brasil, você pode reclamar à ANPD (Lei 13.709/2018, LGPD). No Paraguai, a Lei 7593/2025 prevê uma Agência Nacional de Proteção de Dados Pessoais e entra em vigor no fim de 2027.',
      ] },
      { h: '11. Incidentes e mudanças', items: [
        'Se um incidente de segurança colocar seus dados em risco, avisaremos os afetados e a autoridade conforme a lei.',
        `Se esta política mudar em algo importante, o app pedirá que você a aceite de novo. Vigente desde: ${i.effective}.`,
      ] },
    ],
  },
  terminos: {
    title: 'Termos e condições',
    intro: 'Condições para usar o Vitafolio. Ao aceitar, você confirma que as leu.',
    sections: [
      { h: '1. O serviço', items: [
        `O Vitafolio é um aplicativo para o prontuário, a agenda, os documentos e as cobranças de um consultório. É oferecido por ${i.owner}, ${i.taxId}.`,
        'É para médicos e profissionais de saúde habilitados e para as secretárias que eles autorizarem. Não é para uso direto de pacientes nem para emergências.',
      ] },
      { h: '2. A decisão é do médico', items: [
        'A inteligência artificial, as calculadoras, os alertas de interações e os escores são ferramentas de apoio. Podem errar ou estar incompletos.',
        'Não substituem o critério médico. O médico revisa cada resultado antes de usá-lo e responde pelo diagnóstico, pela receita e pelo tratamento.',
        'No Brasil, a Resolução CFM 2.454/2026 pede, entre outras coisas, registrar no prontuário o uso de IA como apoio e informar o paciente quando for relevante.',
      ] },
      { h: '3. O que cabe ao médico', items: [
        'Ter uma base legal para guardar os dados dos seus pacientes e pedir consentimento quando for necessário.',
        'Cuidar da sua conta do Google, dos seus aparelhos e das suas chaves de IA, e dar acesso só a quem deve ter.',
        'Baixar backups com regularidade e conferir se os dados estão sincronizando.',
        'Não usar o Vitafolio para fins ilegais nem tentar acessar dados de outros.',
      ] },
      { h: '4. Teste grátis', items: [
        'Dura 7 dias ou até 35 pacientes, o que ocorrer primeiro. Não pede cartão.',
        'Ao terminar, você pode ver, imprimir e baixar o que registrou. Para adicionar dados novos é preciso assinar.',
      ] },
      { h: '5. Assinatura', items: [
        'O preço, a moeda, a forma de pagamento e os impostos são mostrados antes da contratação: [PREÇO E FORMA DE PAGAMENTO].',
        'Uma mudança de preço é avisada com [PRAZO] de antecedência e não afeta o que já foi pago.',
        'Os provedores de IA que você usar com sua própria chave cobram à parte.',
      ] },
      { h: '6. Cancelamento', items: [
        `Você pode cancelar quando quiser escrevendo para ${i.contact}. A conta segue ativa até o fim do período pago.`,
        'Reembolsos: [POLÍTICA DE REEMBOLSO]. São respeitados os direitos de arrependimento previstos na lei do seu país.',
        'Depois de cancelar, você mantém seus dados no seu Drive e pode vê-los e baixá-los.',
        'Podemos suspender uma conta por falta de pagamento ou uso indevido. Não apagamos os dados que estão no seu Drive.',
      ] },
      { h: '7. Funcionamento e responsabilidade', items: [
        'Trabalhamos para que o Vitafolio funcione sempre, mas pode haver interrupções ou falhas, próprias ou do Google, da Cloudflare e dos provedores de IA.',
        'Nada nestes termos limita os direitos que a lei não permite limitar. [LIMITE DE RESPONSABILIDADE A DEFINIR COM O ADVOGADO].',
      ] },
      { h: '8. Propriedade', items: [
        'Os dados que você registra são seus e dos seus pacientes. O programa, o nome e o logo são do Vitafolio.',
      ] },
      { h: '9. Mudanças e lei aplicável', items: [
        'Se estes termos mudarem em algo importante, o app pedirá que você os aceite de novo.',
        `Lei e foro: [A DEFINIR COM O ADVOGADO: PARAGUAI / BRASIL]. Vigente desde: ${i.effective}.`,
      ] },
    ],
  },
  paciente: {
    title: 'Aviso de privacidade para o paciente',
    intro: 'O que acontece com o que você escreve nesta ficha.',
    sections: [
      { h: 'Quem recebe seus dados', items: [
        'Quem recebe é o médico ou consultório que enviou este link ou entregou este aparelho. Ele responde pelo seu prontuário.',
        'O Vitafolio é o programa que ele usa. Não recebe nem guarda esta ficha em seus servidores.',
      ] },
      { h: 'Para que são usados', items: [
        'Para atender você e completar seu prontuário. Não são usados para publicidade.',
        'Suas doenças, alergias, remédios e cirurgias são dados de saúde, que a lei protege de forma especial.',
        'Preencher a ficha é voluntário. Você pode deixar em branco o que não quiser responder e contar ao médico na consulta.',
      ] },
      { h: 'Por onde passam', items: [
        'Se preencher no seu celular, suas respostas vão na mensagem de WhatsApp que você envia ao médico.',
        'O médico as guarda no aparelho e no Google Drive dele. O Google pode guardar dados em outros países.',
        'O médico pode usar inteligência artificial como apoio. Pergunte a ele se quiser saber mais ou se não concordar.',
      ] },
      { h: 'Crianças e adolescentes', items: [
        'Se o paciente for menor de idade, quem preenche e aceita a ficha é a mãe, o pai ou o responsável legal.',
      ] },
      { h: 'Seus direitos', items: [
        'Você pode pedir ao médico para ver, corrigir ou receber uma cópia dos seus dados e retirar este consentimento. A lei pode obrigá-lo a conservar o prontuário.',
        'No Brasil, você também pode reclamar à ANPD (LGPD, Lei 13.709/2018). No Paraguai, a Lei 7593/2025 protege esses dados e vale por completo a partir do fim de 2027.',
      ] },
    ],
  },
};

export const legalDoc = (id: LegalDocId, lang: 'es' | 'pt'): LegalDoc => (lang === 'pt' ? pt : es)[id];

/** Página pública de cada texto: /#privacidad, /#terminos y /#paciente (sirve también para la ficha de la app en Google). */
export function legalFromHash(hash: string): LegalDocId | null {
  const m = /^#(privacidad|terminos|paciente)$/.exec(hash);
  return m ? (m[1] as LegalDocId) : null;
}

// ------------------------------------------------------------------
// Aceptación del médico
// ------------------------------------------------------------------
const LS_ACCEPT = 'careapp_legal_aceptado';

/** Lo que se aceptó en este equipo al entrar (pasa a la configuración apenas carga). */
export function localAcceptance(): LegalAcceptance | null {
  try {
    const a = JSON.parse(localStorage.getItem(LS_ACCEPT) || 'null');
    return a && a.version === LEGAL_VERSION && typeof a.at === 'string' ? a : null;
  } catch {
    return null;
  }
}

/** Ya quedó en la configuración del médico: en este equipo no hace falta guardarlo (puede entrar otra persona). */
export function clearLocalAcceptance() {
  try { localStorage.removeItem(LS_ACCEPT); } catch { /* sin almacenamiento */ }
}

export function acceptNow(lang: 'es' | 'pt'): LegalAcceptance {
  const a: LegalAcceptance = { version: LEGAL_VERSION, at: new Date().toISOString(), lang };
  try { localStorage.setItem(LS_ACCEPT, JSON.stringify(a)); } catch { /* sin almacenamiento: queda en la configuración */ }
  return a;
}

/** Fecha y hora de una aceptación, en la hora del equipo: 30/12/2026 09:15. */
export function legalWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
