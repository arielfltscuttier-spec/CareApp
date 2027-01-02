/** Textos de la página de presentación (español y portugués). No pasan por el diccionario de la app. */
export const CONTACT_EMAIL = 'contacto@vitafolioapp.com';

/** `phone`: captura del celular que va encima de la de la computadora. */
export interface IntroShow { img: string; phone?: string; title: string; text: string; alt: string }

export interface IntroText {
  enter: string; see: string; title: string; lead: string; free: string;
  showTitle: string;
  groups: { title: string; shows: IntroShow[] }[];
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
    groups: [
      { title: 'El celular y la computadora, conectados', shows: [
        { img: 'ficha', phone: 'm-ficha', title: 'La misma ficha en todas tus pantallas', text: 'Lo que cargás en el celular aparece en la computadora en segundos, y al revés. Abrís al paciente y ves sus alergias, su medicación y los valores fuera de meta.', alt: 'La misma ficha abierta en la computadora y en el celular' },
        { img: 'qr', phone: 'm-foto', title: 'Una foto con solo apuntar a un código QR', text: 'La computadora muestra el código, lo apuntás con el celular y sacás la foto. Entra sola a la ficha del paciente, sin cables y sin pasarla por WhatsApp.', alt: 'Código QR en la computadora y pantalla para sacar la foto en el celular' },
      ] },
      { title: 'Más cerca de tu paciente', shows: [
        { img: 'previa', phone: 'm-previa', title: 'La preconsulta llega antes que el paciente', text: 'Le mandás un enlace por WhatsApp y completa en su celular sus datos, enfermedades, alergias y remedios. Te lo devuelve y con un toque queda cargado en la ficha.', alt: 'Envío de la ficha previa y el formulario que ve el paciente en su celular' },
        { img: 'whatsapp', title: 'Recetas, indicaciones y controles por WhatsApp', text: 'Se abre el chat del paciente con el mensaje escrito y el enlace al documento, con tu membrete. Vos solo tocás enviar.', alt: 'Hoja de remedios lista para enviar por WhatsApp' },
        { img: 'recordar', title: 'Turnos recordados y confirmados', text: 'Cada paciente de mañana tiene su botón con el aviso preparado. Cuando responde, marcás si confirmó o canceló.', alt: 'Lista de recordatorios de turnos por WhatsApp' },
      ] },
      { title: 'Seguimiento de principio a fin', shows: [
        { img: 'metas', title: 'Metas que el paciente entiende', text: 'Peso, presión, azúcar y colesterol: cómo empezó, cómo está hoy y cuánto le falta. Se lleva su hoja y vos seguís la evolución en la ficha.', alt: 'Hoja de metas de un paciente con la curva de su peso' },
        { img: 'lab', title: 'El laboratorio, por fecha y con color', text: 'Sacale una foto al análisis y la IA que elijas carga los valores para que los revises. Después ves cómo cambian en el tiempo.', alt: 'Tabla con la evolución de signos y laboratorio' },
        { img: 'imagenes', title: 'Un archivo de imágenes por paciente', text: 'Ecografías, electrocardiogramas, radiografías y fotos clínicas, con fecha y descripción. También podés comparar el antes y el después.', alt: 'Fotos y estudios guardados en la ficha de un paciente' },
        { img: 'internado', title: 'Tus internados, día por día', text: 'Evolución, signos, indicaciones y pendientes en una sola pantalla. Al alta, toda la internación queda en la ficha para los controles.', alt: 'Pantalla de un paciente internado con evolución y pendientes' },
      ] },
      { title: 'Evaluaciones según tu especialidad', shows: [
        { img: 'laboral', title: 'Evaluación laboral con el dictamen a mano', text: 'Se completa con lo que ya está en la ficha y propone recomendaciones separadas para el trabajador y para la empresa, sin diagnósticos en la de la empresa. El dictamen lo decidís vos.', alt: 'Dictamen de aptitud laboral con recomendaciones' },
        { img: 'certificado', title: 'Inspección médica y certificados', text: 'Inspección escolar, salud, reposo, enfermedad y acompañante, con los signos tomados de la consulta y listos para firmar.', alt: 'Certificado de inspección médica escolar' },
        { img: 'cara', title: 'Cada especialidad, con su propia ficha', text: 'En estética marcás cada punto de aplicación con su dosis y su lote. También hay fichas para clínica, cardiología, pediatría, ginecología, gastroenterología y cirugía.', alt: 'Cara con los puntos de aplicación marcados' },
      ] },
      { title: 'El consultorio en orden', shows: [
        { img: 'agenda', title: 'Agenda por día, semana o mes', text: 'Con un enlace para que el paciente pida su turno y el estado de cada consulta a la vista.', alt: 'Agenda del día con turnos confirmados' },
        { img: 'estadisticas', title: 'Tus números, sin planillas', text: 'Diagnósticos más frecuentes, edades y consultas por mes. Además, cobros por seguro y caja, con salida a Excel.', alt: 'Estadísticas de diagnósticos y edades' },
      ] },
    ],
    moreTitle: 'Y también',
    more: [
      ['mic', 'Dictado', 'Hablás y el texto va a cada cuadro de la consulta.'],
      ['pill', 'Recetas e indicaciones', 'Con tu membrete y tu firma, en PDF o por WhatsApp.'],
      ['alert', 'Avisos al recetar', 'Alergias, interacciones y función renal. La decisión es siempre tuya.'],
      ['home', 'Paquete para casa', 'Remedios, horarios y controles en una hoja para el paciente.'],
      ['video', 'Videoconsulta', 'Desde el turno, con el enlace listo para mandar al paciente.'],
      ['calc', 'Calculadoras', 'Puntajes y fórmulas médicas siempre a mano.'],
      ['sign', 'Firma en pantalla', 'El paciente firma consentimientos con el dedo.'],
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
    groups: [
      { title: 'O celular e o computador, conectados', shows: [
        { img: 'ficha', phone: 'm-ficha', title: 'A mesma ficha em todas as suas telas', text: 'O que você registra no celular aparece no computador em segundos, e vice-versa. Você abre o paciente e vê alergias, medicação e os valores fora da meta.', alt: 'A mesma ficha aberta no computador e no celular' },
        { img: 'qr', phone: 'm-foto', title: 'Uma foto só apontando para um código QR', text: 'O computador mostra o código, você aponta o celular e tira a foto. Ela entra sozinha na ficha do paciente, sem cabos e sem passar pelo WhatsApp.', alt: 'Código QR no computador e tela para tirar a foto no celular' },
      ] },
      { title: 'Mais perto do seu paciente', shows: [
        { img: 'previa', phone: 'm-previa', title: 'A pré-consulta chega antes do paciente', text: 'Você envia um link pelo WhatsApp e ele preenche no celular seus dados, doenças, alergias e remédios. Ele devolve e, com um toque, tudo entra na ficha.', alt: 'Envio da ficha prévia e o formulário que o paciente vê no celular' },
        { img: 'whatsapp', title: 'Receitas, orientações e controles por WhatsApp', text: 'O chat do paciente abre com a mensagem escrita e o link do documento, com o seu timbrado. Você só toca em enviar.', alt: 'Folha de remédios pronta para enviar por WhatsApp' },
        { img: 'recordar', title: 'Consultas lembradas e confirmadas', text: 'Cada paciente de amanhã tem seu botão com o aviso preparado. Quando ele responde, você marca se confirmou ou cancelou.', alt: 'Lista de lembretes de consultas por WhatsApp' },
      ] },
      { title: 'Acompanhamento do começo ao fim', shows: [
        { img: 'metas', title: 'Metas que o paciente entende', text: 'Peso, pressão, açúcar e colesterol: como começou, como está hoje e quanto falta. Ele leva a folha e você acompanha a evolução na ficha.', alt: 'Folha de metas de um paciente com a curva do peso' },
        { img: 'lab', title: 'Os exames, por data e com cor', text: 'Tire uma foto do exame e a IA que você escolher preenche os valores para você revisar. Depois, acompanhe como mudam no tempo.', alt: 'Tabela com a evolução de sinais e exames' },
        { img: 'imagenes', title: 'Um arquivo de imagens por paciente', text: 'Ultrassons, eletrocardiogramas, radiografias e fotos clínicas, com data e descrição. Você também pode comparar o antes e o depois.', alt: 'Fotos e exames guardados na ficha de um paciente' },
        { img: 'internado', title: 'Seus internados, dia a dia', text: 'Evolução, sinais, prescrição e pendências em uma só tela. Na alta, toda a internação fica na ficha para os retornos.', alt: 'Tela de um paciente internado com evolução e pendências' },
      ] },
      { title: 'Avaliações conforme a sua especialidade', shows: [
        { img: 'laboral', title: 'Avaliação ocupacional com o parecer à mão', text: 'É preenchida com o que já está na ficha e propõe recomendações separadas para o trabalhador e para a empresa, sem diagnósticos na da empresa. O parecer é você quem decide.', alt: 'Parecer de aptidão ocupacional com recomendações' },
        { img: 'certificado', title: 'Inspeção médica e atestados', text: 'Atestado escolar, de saúde, repouso, doença e acompanhante, com os sinais trazidos da consulta e prontos para assinar.', alt: 'Atestado médico escolar' },
        { img: 'cara', title: 'Cada especialidade, com a sua própria ficha', text: 'Em estética você marca cada ponto de aplicação com dose e lote. Também há fichas para clínica, cardiologia, pediatria, ginecologia, gastroenterologia e cirurgia.', alt: 'Rosto com os pontos de aplicação marcados' },
      ] },
      { title: 'O consultório em ordem', shows: [
        { img: 'agenda', title: 'Agenda por dia, semana ou mês', text: 'Com um link para o paciente pedir horário e a situação de cada consulta à vista.', alt: 'Agenda do dia com consultas confirmadas' },
        { img: 'estadisticas', title: 'Seus números, sem planilhas', text: 'Diagnósticos mais frequentes, idades e consultas por mês. E ainda cobranças por convênio e caixa, com saída para Excel.', alt: 'Estatísticas de diagnósticos e idades' },
      ] },
    ],
    moreTitle: 'E também',
    more: [
      ['mic', 'Ditado', 'Você fala e o texto vai para cada campo da consulta.'],
      ['pill', 'Receitas e orientações', 'Com seu timbrado e sua assinatura, em PDF ou por WhatsApp.'],
      ['alert', 'Avisos ao prescrever', 'Alergias, interações e função renal. A decisão é sempre sua.'],
      ['home', 'Pacote para casa', 'Remédios, horários e controles em uma folha para o paciente.'],
      ['video', 'Teleconsulta', 'A partir do horário marcado, com o link pronto para enviar ao paciente.'],
      ['calc', 'Calculadoras', 'Escores e fórmulas médicas sempre à mão.'],
      ['sign', 'Assinatura na tela', 'O paciente assina consentimentos com o dedo.'],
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
