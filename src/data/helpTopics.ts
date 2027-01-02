/** Preguntas frecuentes del menú Ayuda. Cada respuesta es una lista de pasos o frases cortas. */
export interface HelpTopic { q: string; a: string[] }

export const HELP_TOPICS: HelpTopic[] = [
  { q: '¿Cómo pongo Vitafolio como una app en mi celular?', a: [
    'Android: abra Vitafolio en Chrome, toque los tres puntos y elija "Agregar a la pantalla de inicio" o "Instalar app".',
    'iPhone: abra Vitafolio en Safari, toque el botón Compartir y elija "Agregar a inicio".',
  ] },
  { q: '¿Cómo veo mis pacientes en otro equipo?', a: [
    'Entre en el otro equipo con el mismo Gmail.',
    'Si arriba aparece "Reconectar Google", tóquelo.',
    'Espere unos segundos: los pacientes bajan solos.',
  ] },
  { q: '¿Dónde quedan guardados mis pacientes?', a: [
    'En su equipo y en su propio Google Drive, en una carpeta privada de la app.',
    'Si usa la ayuda de la IA, el caso que usted consulta se manda a la IA que eligió.',
  ] },
  { q: '¿Funciona sin internet?', a: [
    'Sí. Puede seguir cargando pacientes y consultas.',
    'Cuando vuelve internet, los datos se copian a su Google Drive.',
    'La IA, los mensajes de ayuda y el envío por WhatsApp sí necesitan internet.',
  ] },
  { q: '¿Cómo cambio mi logo, mi firma o mis datos?', a: [
    'Toque Configuración y busque "Mis datos" o "Membretes".',
    'Haga el cambio y toque Guardar.',
  ] },
  { q: '¿Cómo cambio las fichas de mi especialidad?', a: [
    'Toque Configuración y después "Especialidades".',
    'Marque una o varias. Lo que ya cargó no se borra.',
  ] },
  { q: '¿Cómo paso una foto del celular a la computadora?', a: [
    'En el celular, toque Foto y elija el paciente.',
    'La foto aparece sola en la ficha de ese paciente en la computadora.',
  ] },
  { q: '¿Cómo mando una receta por WhatsApp?', a: [
    'Abra la receta para imprimir y toque el botón de WhatsApp.',
    'El paciente debe tener su celular cargado en la ficha.',
  ] },
  { q: '¿Cómo hago más rápido una consulta?', a: [
    'Toque "Copiar de la atención anterior", marque lo que sigue igual y confirme.',
    'En Enfermedad actual, Examen físico e Indicaciones, toque "Frases" para usar una guía o guardar textos suyos.',
    'Use el índice para saltar de una parte a otra. El botón Guardar queda siempre a la vista.',
  ] },
  { q: '¿Cómo preparo las hojas que el paciente se lleva a casa?', a: [
    'En la ficha o al final de la consulta, toque "Preparar paquete para el paciente".',
    'Marque lo que quiere mostrar y corrija los textos. La vista previa cambia al instante.',
    'Toque "Descargar PDF" o "Imprimir". La receta se imprime aparte.',
  ] },
  { q: '¿Cómo elijo qué IA usar?', a: [
    'Toque Configuración y después "Motor de IA".',
    'Elija una IA para cada tarea: audio, lectura de análisis, y diagnósticos y sugerencias.',
    'Si no sabe cuál, toque "Configurar por mí": abre la página de la clave y usted solo la pega.',
    'Cada IA se paga con la cuenta de usted en esa empresa, no con Vitafolio.',
    'Lo que dice la IA es una sugerencia: usted revisa y decide.',
  ] },
  { q: '¿Cómo hago una copia de respaldo?', a: [
    'Toque Configuración, después "Respaldos" y "Descargar respaldo ahora".',
    'Guarde el archivo en un pendrive o en otra carpeta segura.',
  ] },
  { q: 'No veo una novedad de la app, ¿qué hago?', a: [
    'Guarde lo que esté escribiendo.',
    'Cierre Vitafolio del todo y vuelva a abrirla.',
  ] },
];
