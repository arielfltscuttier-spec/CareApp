/** Textos de la página de presentación (español y portugués). No pasan por el diccionario de la app. */
export const CONTACT_EMAIL = 'contacto@vitafolioapp.com';

export interface IntroText {
  enter: string; see: string; title: string; lead: string; free: string;
  showTitle: string;
  shows: { img: string; title: string; text: string; alt: string }[];
  moreTitle: string; more: [icon: string, title: string, text: string][];
  safeTitle: string; safe: [title: string, text: string][];
  faqTitle: string; faq: [q: string, a: string][];
  endTitle: string; endText: string; write: string; sample: string; altHome: string; altPhone: string;
}

export const INTRO: Record<'es' | 'pt', IntroText> = {
  es: {
    enter: 'Entrar a Vitafolio', see: 'Ver qué hace',
    title: 'Tu consultorio entero, en una sola carpeta',
    lead: 'Historia clínica, recetas, laboratorio, agenda y cobros. Hecha por un médico, para usar en la computadora, la tablet y el celular.',
    free: 'Por ahora el acceso es por invitación. Para pedir el tuyo, escribinos a',
    showTitle: 'Así se ve por dentro',
    shows: [
      { img: 'ficha', title: 'El paciente de un vistazo', text: 'Alergias, medicación vigente, próximo control y los valores fuera de meta, todo apenas abrís la ficha.', alt: 'Ficha de un paciente con alergias, medicación y valores' },
      { img: 'lab', title: 'El laboratorio, por fecha y con color', text: 'Sacale una foto al análisis y la IA que elijas carga los valores para que los revises. Después ves cómo cambian en el tiempo.', alt: 'Tabla con la evolución de signos y laboratorio' },
      { img: 'agenda', title: 'Agenda con aviso por WhatsApp', text: 'Turnos por día, semana o mes, recordatorios para mañana y un enlace para que el paciente pida su turno.', alt: 'Agenda del día con turnos confirmados' },
      { img: 'estadisticas', title: 'Tus números, sin planillas', text: 'Diagnósticos más frecuentes, edades y consultas por mes. Además, cobros por seguro y caja, con salida a Excel.', alt: 'Estadísticas de diagnósticos y edades' },
      { img: 'cara', title: 'Estética, punto por punto', text: 'Marcá en la cara o el cuerpo dónde aplicaste, con dosis y lote. La próxima vez repetís la sesión y comparás el antes y el después.', alt: 'Cara con los puntos de aplicación marcados' },
    ],
    moreTitle: 'Y también',
    more: [
      ['mic', 'Dictado', 'Hablás y el texto va a cada cuadro de la consulta.'],
      ['pill', 'Recetas e indicaciones', 'Con tu membrete y tu firma, en PDF o por WhatsApp.'],
      ['alert', 'Avisos al recetar', 'Alergias, interacciones y función renal. La decisión es siempre tuya.'],
      ['bed', 'Internación', 'Evolución diaria, indicaciones, alta y preoperatorio.'],
      ['home', 'Paquete para casa', 'Remedios, horarios y controles en una hoja para el paciente.'],
      ['work', 'Salud laboral', 'Evaluaciones y certificados completados desde la ficha.'],
      ['calc', 'Calculadoras', 'Puntajes y fórmulas médicas siempre a mano.'],
      ['lang', 'Español y portugués', 'Con guaraníes o reales, según dónde atiendas.'],
    ],
    safeTitle: 'Los datos de tus pacientes quedan en tu Google Drive',
    safe: [
      ['En tu cuenta', 'Se guardan en una carpeta privada de tu propio Drive. Vitafolio no ve el resto de tus archivos.'],
      ['También sin internet', 'Seguís trabajando y se sincroniza cuando vuelve la conexión.'],
      ['Con tu huella o PIN', 'Podés bloquear la app en cada equipo. También se bloquea sola si no la usás.'],
    ],
    faqTitle: 'Preguntas frecuentes',
    faq: [
      ['¿Tengo que instalar algo?', 'No. Se abre en el navegador. Si querés, la agregás a la pantalla de inicio del celular y queda como una app.'],
      ['¿Mi secretaria puede usarla?', 'Sí. Entra con su propio correo de Google y trabaja con la agenda y los cobros que vos le compartas.'],
      ['¿La IA decide por mí?', 'No. Solo sugiere, y vos revisás todo antes de guardar. Usarla es opcional y cada médico usa su propia cuenta de IA.'],
      ['¿Sirve para mi especialidad?', 'Sirve para consultorio general y tiene fichas propias para varias especialidades, como estética, ginecología y pediatría.'],
    ],
    endTitle: '¿La probamos en tu consultorio?', endText: 'Escribinos tu nombre, tu especialidad y tu correo de Gmail para darte acceso.', write: 'Pedir acceso',
    sample: 'Las pantallas muestran pacientes inventados.', altHome: 'Pantalla de inicio de Vitafolio en la computadora', altPhone: 'Vitafolio en el celular',
  },
  pt: {
    enter: 'Entrar no Vitafolio', see: 'Ver o que faz',
    title: 'Seu consultório inteiro, em uma só pasta',
    lead: 'Prontuário, receitas, exames, agenda e cobranças. Feito por um médico, para usar no computador, no tablet e no celular.',
    free: 'Por enquanto o acesso é por convite. Para pedir o seu, escreva para',
    showTitle: 'Veja por dentro',
    shows: [
      { img: 'ficha', title: 'O paciente em um olhar', text: 'Alergias, medicação em uso, próximo retorno e os valores fora da meta, tudo assim que você abre a ficha.', alt: 'Ficha de um paciente com alergias, medicação e valores' },
      { img: 'lab', title: 'Os exames, por data e com cor', text: 'Tire uma foto do exame e a IA que você escolher preenche os valores para você revisar. Depois, acompanhe como mudam no tempo.', alt: 'Tabela com a evolução de sinais e exames' },
      { img: 'agenda', title: 'Agenda com aviso por WhatsApp', text: 'Consultas por dia, semana ou mês, lembretes para amanhã e um link para o paciente pedir horário.', alt: 'Agenda do dia com consultas confirmadas' },
      { img: 'estadisticas', title: 'Seus números, sem planilhas', text: 'Diagnósticos mais frequentes, idades e consultas por mês. E ainda cobranças por convênio e caixa, com saída para Excel.', alt: 'Estatísticas de diagnósticos e idades' },
      { img: 'cara', title: 'Estética, ponto por ponto', text: 'Marque no rosto ou no corpo onde aplicou, com dose e lote. Na próxima vez, repita a sessão e compare o antes e o depois.', alt: 'Rosto com os pontos de aplicação marcados' },
    ],
    moreTitle: 'E também',
    more: [
      ['mic', 'Ditado', 'Você fala e o texto vai para cada campo da consulta.'],
      ['pill', 'Receitas e orientações', 'Com seu timbrado e sua assinatura, em PDF ou por WhatsApp.'],
      ['alert', 'Avisos ao prescrever', 'Alergias, interações e função renal. A decisão é sempre sua.'],
      ['bed', 'Internação', 'Evolução diária, prescrição, alta e pré-operatório.'],
      ['home', 'Pacote para casa', 'Remédios, horários e controles em uma folha para o paciente.'],
      ['work', 'Saúde ocupacional', 'Avaliações e atestados preenchidos a partir da ficha.'],
      ['calc', 'Calculadoras', 'Escores e fórmulas médicas sempre à mão.'],
      ['lang', 'Português e espanhol', 'Em reais ou guaranis, conforme onde você atende.'],
    ],
    safeTitle: 'Os dados dos seus pacientes ficam no seu Google Drive',
    safe: [
      ['Na sua conta', 'Ficam em uma pasta privada do seu próprio Drive. O Vitafolio não vê o resto dos seus arquivos.'],
      ['Também sem internet', 'Você continua trabalhando e tudo sincroniza quando a conexão volta.'],
      ['Com sua digital ou PIN', 'Você pode bloquear o app em cada aparelho. Ele também se bloqueia sozinho quando não é usado.'],
    ],
    faqTitle: 'Perguntas frequentes',
    faq: [
      ['Preciso instalar alguma coisa?', 'Não. Abre no navegador. Se quiser, adicione à tela inicial do celular e ele fica como um app.'],
      ['Minha secretária pode usar?', 'Sim. Ela entra com o próprio e-mail do Google e trabalha com a agenda e as cobranças que você compartilhar.'],
      ['A IA decide por mim?', 'Não. Ela só sugere, e você revisa tudo antes de salvar. O uso é opcional e cada médico usa sua própria conta de IA.'],
      ['Serve para a minha especialidade?', 'Serve para consultório geral e tem fichas próprias para várias especialidades, como estética, ginecologia e pediatria.'],
    ],
    endTitle: 'Vamos testar no seu consultório?', endText: 'Envie seu nome, sua especialidade e seu e-mail do Gmail para liberarmos o acesso.', write: 'Pedir acesso',
    sample: 'As telas mostram pacientes fictícios.', altHome: 'Tela inicial do Vitafolio no computador', altPhone: 'Vitafolio no celular',
  },
};
