/**
 * Cirugía plástica y procedimientos estéticos: textos de consentimiento y protocolos quirúrgicos.
 * Validados a partir del material de Ariel (Drive > Care App) y técnicas habituales de cirugía general y ginecología.
 * Archivo de datos: no lleva lógica.
 */

export interface SurgeryInfo { title: string; what: string; who?: string; how: string; limits: string; contra: string; risks: string[]; alt: string; post: string; extra?: string; }
export interface InjectableInfo { title: string; what: string; how: string; limits: string; contra: string; risks: string[]; alt: string; post: string; alarm: string | string[]; }
export interface ProtocolInfo { t: string; pos: string; steps: string[]; group: string; }

export const PLASTIC_PRE = "Realizarme los estudios prequirúrgicos indicados (análisis, evaluación cardiovascular, imágenes). Respetar el ayuno que indique el anestesiólogo. Suspender aspirina, antiinflamatorios, vitamina E, omega 3 y suplementos de hierbas en las fechas indicadas. **No fumar ni usar nicotina (cigarrillo, vapeador, parches) desde 4 semanas antes hasta 4 semanas después de la cirugía**, porque aumenta mucho el riesgo de pérdida de piel e infección.";

export const PLASTIC_GENERAL_RISKS: string[] = [
  "Infección, sangrado, hematoma o seroma, que pueden requerir drenaje, antibióticos o una nueva cirugía.",
  "Cicatrices anchas, gruesas (hipertróficas) o queloides, y cambios de color de la piel.",
  "Trombosis venosa profunda y embolia pulmonar, que pueden ser graves o mortales. Se usan medidas de prevención según mi riesgo.",
  "Riesgos de la anestesia: reacciones a medicamentos, problemas del corazón o de la respiración. Ante una complicación, puede ser necesario el traslado a un hospital de mayor complejidad.",
  "Reacciones alérgicas a la cinta adhesiva, los hilos, los desinfectantes o los medicamentos usados durante o después de la cirugía.",
  "Retraso de la cicatrización, apertura de la herida o pérdida de piel, que pueden requerir curaciones prolongadas, otra cirugía o injertos. Mucho más frecuente en fumadores.",
  "Dolor crónico por nervios atrapados en la cicatriz (poco frecuente).",
  "Efectos a largo plazo: el envejecimiento, los cambios de peso o los embarazos pueden cambiar el resultado con los años.",
  "Resultado que no cumpla mis expectativas, asimetrías y necesidad de un retoque o de otra cirugía."
];

export const PLASTIC_SURGERIES: Record<string, SurgeryInfo> = {
  "braquio": {
    "title": "Braquioplastia (cirugía de brazos)",
    "limits": "Deja una cicatriz larga y permanente en la cara interna del brazo, a veces hasta la axila o el codo. No reemplaza bajar de peso ni tonifica el músculo.",
    "contra": "Peso no estable o pérdida de peso todavía en curso, problemas de circulación o de drenaje linfático del brazo, tabaquismo activo, expectativas no realistas sobre la cicatriz.",
    "what": "Es una cirugía que retira el exceso de piel y grasa de la parte superior de los brazos, en general después de bajar mucho de peso o por el envejecimiento. Busca tensar la piel y dar un contorno más firme. Puede mejorar la comodidad al usar ropa de manga corta.",
    "who": "Personas con piel colgante en los brazos y peso estable, que aceptan cambiar flacidez por una cicatriz visible.",
    "how": "Con anestesia general o regional con sedación. Se hace una incisión en la cara interna del brazo, cuya longitud depende de la piel a retirar, a veces extendida hacia la axila. Se retira la piel y grasa sobrante (a veces con liposucción) y se cierra por planos.",
    "risks": [
      "Cicatriz larga y visible en la cara interna del brazo, que puede ensancharse, engrosarse, desplazarse o quedar más oscura. Su calidad final no se puede predecir.",
      "Apertura de la herida o cicatrización lenta, sobre todo cerca de la axila y el codo.",
      "Adormecimiento, hormigueo o dolor en el brazo o antebrazo por lesión de nervios de la piel, a menudo temporal pero que puede ser permanente.",
      "Hinchazón prolongada del brazo o la mano (linfedema).",
      "Asimetría entre ambos brazos, o piel sobrante en los extremos de la cicatriz.",
      "Seroma o hematoma en el brazo que puede requerir punciones o drenaje.",
      "Cicatriz que se retrae y tira al levantar el brazo, que puede requerir otra cirugía.",
      "Si se combina con liposucción de brazos, se suman sus riesgos (irregularidades, hundimientos)."
    ],
    "alt": "Liposucción (si sobra grasa y no piel), ejercicio y dieta, sabiendo que no corrigen el exceso de piel. También no operarse.",
    "post": "Usar la manga o prenda de compresión indicada. Mantener los brazos algo elevados y evitar levantarlos por encima de los hombros o cargar peso durante 3 a 4 semanas. No fumar. Proteger la cicatriz del sol."
  },
  "colgajos": {
    "title": "Injertos de piel y colgajos (cobertura cutánea)",
    "limits": "La piel injertada o el colgajo nunca son iguales a la piel normal: cambian el color, la textura, la sensibilidad y el grosor. La zona de donde se toma el tejido también queda con cicatriz.",
    "contra": "Infección activa no controlada en la herida, mala circulación sin evaluar, tabaquismo activo (aumenta mucho la pérdida del injerto o colgajo), enfermedades que impidan la cicatrización sin tratar.",
    "what": "Es una cirugía para cubrir una herida o un defecto de piel que no puede cerrarse con puntos, causado por un traumatismo, un tumor, una cirugía previa, una quemadura o un problema de circulación. Se puede usar un **injerto** (piel que se separa por completo de otra parte del cuerpo y se coloca en la herida), un **colgajo** (piel, grasa, músculo o fascia que se traslada con su propia circulación) o una **piel artificial** temporal.",
    "who": "Personas con heridas que no cierran solas o en lugares especiales (cara, pliegues, articulaciones), cuando el cierre directo o la cicatrización espontánea no son posibles o darían un mal resultado.",
    "how": "Con anestesia local, regional o general. El injerto fino se toma con un dermatomo, en general del muslo; la zona donante tarda 15 a 21 días en cerrar con curaciones y queda con un cambio de color. El injerto de espesor total se toma de la ingle, detrás de la oreja o sobre la clavícula y se cierra con puntos. En los colgajos, a veces la zona donante necesita a su vez un injerto.",
    "risks": [
      "Pérdida parcial o total del injerto o del colgajo por hematoma, seroma, infección, presión, hinchazón, mala circulación o roce, que puede requerir una nueva cirugía.",
      "La piel injertada es más fina, menos flexible y más sensible a los golpes, y no tiene glándulas: necesita hidratación de por vida.",
      "Zona donante: herida que tarda en cerrar, infección, cicatriz de mala calidad o queloide, deformidad o pérdida de función, lesión de nervios o vasos.",
      "Cicatrización lenta: algunas zonas pueden tardar meses en curar y necesitar curaciones frecuentes o retirar tejido.",
      "Irregularidades, hundimientos, pliegues o diferencia de color entre la zona tratada y la piel vecina.",
      "Disminución o pérdida de la sensibilidad en la zona tratada, que puede no recuperarse del todo.",
      "Dolor crónico por atrapamiento de nervios en la cicatriz (muy poco frecuente)."
    ],
    "alt": "Curaciones hasta el cierre por segunda intención (en heridas pequeñas), cierre directo si es posible, terapia de presión negativa, o no operarse.",
    "post": "No mover ni mojar el injerto hasta que el cirujano lo indique. Mantener la zona en reposo y elevada si es un miembro. Cumplir las curaciones de la zona donante. No fumar. Hidratar y proteger del sol la piel injertada de por vida."
  },
  "abdominoplastia": {
    "limits": "No elimina todas las estrías (solo las de la piel que se retira), no reemplaza bajar de peso y deja una cicatriz permanente.",
    "contra": "Embarazo o planes de embarazo, obesidad importante, tabaquismo activo, diabetes no controlada, trombosis previa sin evaluación, expectativas no realistas.",
    "title": "Abdominoplastia (dermolipectomía abdominal)",
    "what": "Es una cirugía mayor que retira el exceso de piel y grasa de la parte media e inferior del abdomen y, cuando hace falta, une los músculos rectos separados (plicatura de la diástasis) que suelen quedar después de embarazos o cambios grandes de peso.",
    "who": "Hombres y mujeres con piel abdominal flácida, estrías debajo del ombligo y debilidad de la pared que no mejora con ejercicio, con peso estable y sin planes de nuevos embarazos. Quien necesita bajar de peso debe esperar a lograrlo y mantenerlo antes de operarse.",
    "how": "Con anestesia general o raquídea con sedación. Se hace una incisión horizontal baja (por encima del pubis, que se oculta con la ropa interior), cuya longitud depende de la piel a retirar, y otra alrededor del ombligo para reubicarlo. La cicatriz suele tener forma de U suave y puede ir de cadera a cadera. Se despega la piel, se cosen los músculos en la línea media, se retira la piel sobrante, se rehace el ombligo y se dejan drenajes por algunos días. En la **dermolipectomía** se retira piel y grasa sin tocar los músculos. Puede combinarse con liposucción u otras cirugías. Si se reparan los músculos, la recuperación es larga y exige compromiso con los cuidados.",
    "risks": [
      "Cicatriz larga en la parte baja del abdomen y alrededor del ombligo, que puede ensancharse o engrosarse.",
      "Pérdida de piel (necrosis) o apertura de la herida, mucho más frecuente en fumadores, diabéticos o si se combina con liposucción amplia.",
      "Ombligo mal ubicado, deformado o con pérdida de tejido.",
      "Pequeños pliegues de piel en los extremos de la cicatriz (\"orejas\"), que pueden requerir un retoque.",
      "Necrosis de grasa, endurecimientos o irregularidades.",
      "Disminución de la sensibilidad en la parte baja del abdomen, a veces permanente.",
      "Complicaciones pulmonares: embolia pulmonar o colapso parcial de los pulmones después de la anestesia general; también embolia grasa, poco frecuente pero muy grave.",
      "Dolor crónico por nervios atrapados en la cicatriz (poco frecuente), que suele mejorar con el tiempo o con tratamiento.",
      "Un embarazo, el envejecimiento o un cambio importante de peso después de la cirugía pueden alterar el resultado."
    ],
    "alt": "Mini abdominoplastia (si el exceso de piel es poco y solo debajo del ombligo), liposucción sola (solo si la piel es buena y no hay diástasis), ejercicio y faja, o no operarse.",
    "post": "Caminar un poco inclinado hacia adelante los primeros días. Usar faja 4 a 6 semanas. Cuidar los drenajes hasta que se retiren. Cumplir la prevención de trombosis indicada y caminar desde el primer día. No hacer esfuerzos ni levantar peso durante al menos 6 semanas."
  },
  "lifting": {
    "limits": "No detiene el envejecimiento, no mejora la calidad ni las manchas de la piel, ni las arrugas finas alrededor de la boca y los ojos.",
    "contra": "Presión arterial no controlada, tabaquismo activo, trastornos de la coagulación, expectativas no realistas.",
    "title": "Lifting facial (ritidoplastia)",
    "what": "Es una cirugía que atenúa los signos del envejecimiento en la cara y el cuello reposicionando los tejidos profundos (SMAS), redistribuyendo volúmenes y retirando la piel sobrante. No detiene el envejecimiento: la piel sigue envejeciendo después de la cirugía.",
    "who": "Hombres y mujeres con flacidez en mejillas, pérdida de definición de la mandíbula, surcos marcados y piel caída del cuello, con buena salud y presión arterial controlada.",
    "how": "Con anestesia local y sedación o anestesia general. Las incisiones se ubican en la sien (dentro o en el borde del cabello), delante de la oreja, alrededor del lóbulo y detrás de la oreja. A veces se agrega una incisión bajo el mentón para el cuello. Se tensan los planos profundos y se acomoda la piel sin tensión excesiva. Pueden dejarse drenajes por 1 o 2 días y un vendaje.",
    "risks": [
      "Hematoma, más frecuente en personas con presión alta, que puede requerir volver al quirófano.",
      "Lesión de ramas del nervio facial, con debilidad o parálisis de parte de la cara, casi siempre transitoria y raramente permanente.",
      "Lesión del nervio auricular mayor, con adormecimiento de la oreja.",
      "Pérdida de piel en los bordes de las incisiones y caída de cabello cerca de las cicatrices; ambas muy relacionadas con el cigarrillo.",
      "Cambio en la línea del cabello o de las patillas, y deformidad del lóbulo de la oreja.",
      "Adormecimiento de mejillas y orejas durante semanas o meses.",
      "Acumulación de saliva o fístula de la glándula parótida (poco frecuente).",
      "Hinchazón, moretones y sensación de tirantez durante semanas; el resultado definitivo se ve a los 3 a 6 meses.",
      "Irregularidades o bandas en el cuello, pliegues de piel cerca de las orejas, o aspecto \"estirado\" o poco natural.",
      "Cambios de color de la piel (manchas) y vasitos visibles en las zonas despegadas.",
      "El efecto no es permanente: dura varios años según la piel, la edad y los hábitos, y puede necesitarse otro lifting en el futuro.",
      "Si se combina con cirugía de párpados, cejas o relleno de grasa, se suman los riesgos de esos procedimientos."
    ],
    "alt": "Toxina botulínica, rellenos, bioestimuladores, láser, ultrasonido focalizado o hilos, sabiendo que ninguno reemplaza a la cirugía cuando la flacidez es importante. También no operarse.",
    "post": "Dormir boca arriba con la cabeza elevada. Controlar la presión arterial. Evitar esfuerzos, calor intenso, sauna y sol durante varios meses. No fumar. Asistir a los controles para retirar puntos y vigilar la cicatrización."
  },
  "lipo": {
    "limits": "No trata la obesidad ni la celulitis, no tensa la piel flácida y no evita que la grasa vuelva a acumularse si subo de peso.",
    "contra": "Obesidad importante, embarazo, enfermedades graves del corazón, pulmón o coagulación, trombosis previa sin evaluación, expectativas no realistas.",
    "title": "Liposucción, lipoescultura y lipotransferencia",
    "what": "Es una cirugía que retira depósitos localizados de grasa que no responden a dieta y ejercicio, para mejorar el contorno en zonas como abdomen, flancos, espalda, muslos, caderas, brazos o papada. **No es un tratamiento para la obesidad** ni reemplaza un estilo de vida saludable.",
    "who": "Personas con peso cercano al ideal o sobrepeso leve, con grasa localizada bien delimitada y piel con buena elasticidad.",
    "how": "Con anestesia local y sedación o anestesia general. Se hacen incisiones de pocos milímetros, se infiltra una solución con anestésico y adrenalina (tumescente) y se aspira la grasa con cánulas. Si se aspira un volumen grande (más de 5 litros en total), debo quedarme internado/a esa noche. En la **lipotransferencia**, parte de la grasa aspirada se purifica y se inyecta en otra zona para darle volumen. Puede combinarse con otras cirugías (abdominoplastia, lifting). En algunos casos el cirujano puede recomendar guardar una unidad de mi propia sangre por si hiciera falta una transfusión.",
    "risks": [
      "Irregularidades del contorno: hundimientos, ondulaciones, asimetrías o flacidez si la piel no se retrae lo suficiente.",
      "Moretones e hinchazón que pueden durar semanas o meses; endurecimientos (fibrosis).",
      "Seroma que puede requerir punciones.",
      "Adormecimiento o cambios de sensibilidad, manchas oscuras o quemaduras en la piel.",
      "Desequilibrio de líquidos y toxicidad por el anestésico local, sobre todo en volúmenes grandes.",
      "Complicaciones graves poco frecuentes: trombosis, embolia pulmonar, **embolia grasa** y perforación de órganos del abdomen.",
      "Pérdida importante de líquidos o sangre (shock), sobre todo cuando se aspiran muchas zonas en la misma cirugía; puede requerir internación, transfusión o terapia intensiva.",
      "El riesgo aumenta cuando se tratan muchas zonas o se combina con otras cirugías.",
      "Lipotransferencia: una parte variable de la grasa injertada se reabsorbe (a veces la mitad o más) y puede hacer falta otra sesión. También pueden formarse quistes de grasa o endurecimientos.",
      "Las células de grasa retiradas no vuelven, pero las que quedan pueden crecer: si subo de peso, el contorno puede cambiar. También influyen la edad y los embarazos."
    ],
    "alt": "Dieta y actividad física supervisadas, tratamientos no invasivos (criolipólisis, radiofrecuencia, ultrasonido) o abdominoplastia cuando sobra mucha piel. También no operarse.",
    "post": "Usar la faja de forma continua 4 a 6 semanas. Caminar desde el primer día. Hacer drenaje linfático o ultrasonido si se indica. Hidratarme bien. Evitar el sol hasta que desaparezcan los moretones.",
    "extra": "**Si además se hace lipoinyección en glúteos**, se firma un consentimiento aparte: tiene riesgo de embolia grasa, que puede ser mortal."
  },
  "mamas": {
    "limits": "No elimina estrías. No levanta lo suficiente las mamas muy caídas (para eso hace falta además una mastopexia). No cambia la areola ni el pezón. La mama con implante es más firme y menos móvil, y se ve menos natural cuanto más grande es el implante. El tamaño final puede ser distinto del esperado.",
    "contra": "Embarazo o lactancia actual; infección activa; absceso, mastitis o tumor de mama recientes; cáncer de mama no controlado; radioterapia previa del tórax; trastornos de la coagulación o del sistema inmune; inestabilidad emocional o expectativas no realistas; no aceptar la posibilidad de futuras cirugías o de retirar los implantes.",
    "title": "Aumento mamario con implantes (mamoplastia de aumento)",
    "what": "Es una cirugía que aumenta el tamaño y mejora la forma de las mamas colocando implantes de gel de silicona (o solución salina) delante o detrás del músculo pectoral.",
    "who": "Mujeres adultas con desarrollo mamario completo que desean más volumen, corregir asimetrías o recuperar volumen perdido después de embarazos, lactancia o bajada de peso, con buena salud y expectativas realistas.",
    "how": "Con anestesia general o local con sedación profunda. La incisión puede estar en el surco bajo la mama, alrededor de la areola o en la axila. Se crea un bolsillo detrás de la glándula, de la fascia o del músculo y se coloca el implante. Se cierra por planos y se coloca un sostén quirúrgico.",
    "risks": [
      "**Los implantes no duran toda la vida.** Es probable que en el futuro necesite otras cirugías para cambiarlos o retirarlos.",
      "Contractura capsular: la cicatriz alrededor del implante se endurece y puede causar dolor o deformidad.",
      "Rotura del implante, que con silicona puede no dar síntomas (\"rotura silenciosa\").",
      "Mala posición, desplazamiento, ondulaciones visibles o palpables (rippling), caída de la mama con el tiempo.",
      "Cambios de sensibilidad en el pezón o la mama, temporales o permanentes. Puede afectar la lactancia.",
      "**Linfoma anaplásico de células grandes asociado a implantes (BIA-ALCL)**: un cáncer poco frecuente del sistema inmune, más relacionado con implantes texturizados. También se describieron casos raros de otros cánceres en la cápsula.",
      "Síntomas generales que algunas pacientes atribuyen a los implantes (cansancio, dolores articulares, problemas de memoria), conocidos como \"enfermedad del implante mamario\".",
      "Los implantes pueden dificultar la mamografía y la detección de un cáncer de mama: siempre debo avisar al radiólogo que los tengo. Si tengo 35 años o más, o antecedentes de enfermedad mamaria, se recomienda mamografía antes de la cirugía.",
      "Infección: puede aparecer en cualquier momento y obligar a retirar el implante. La nueva colocación puede demorar 3 a 8 meses o más. En casos raros, síndrome de shock tóxico, que pone en riesgo la vida.",
      "Exposición o salida del implante a través de la piel (extrusión) si los tejidos que lo cubren se adelgazan o cicatrizan mal.",
      "Adelgazamiento del tejido de la mama y deformidad de la pared del tórax por la presión del implante, en general irreversible.",
      "Depósitos de calcio alrededor del implante, que se ven en la mamografía y pueden requerir biopsias.",
      "Secreción de leche por el pezón (galactorrea) después de la cirugía.",
      "Si se usa bloqueo anestésico entre las costillas, neumotórax, en general leve.",
      "Retirar los implantes no siempre devuelve las mamas a como estaban antes.",
      "Actividades o trabajos con golpes en el pecho pueden desplazar o romper los implantes."
    ],
    "alt": "Sostén con relleno, transferencia de grasa propia (con límite de volumen) o no operarse.",
    "post": "Usar el sostén indicado. No levantar peso ni elevar los brazos de golpe durante 3 a 4 semanas. Dormir boca arriba. Asistir a los controles. Para implantes de silicona se recomienda **ecografía o resonancia a los 5 a 6 años de la cirugía y después cada 2 a 3 años**, aunque no tenga síntomas.",
    "extra": "Me entregaron la **tarjeta del implante** con marca, modelo, tamaño, superficie, lote y número de serie. Debo guardarla."
  },
  "rino": {
    "limits": "No cambia el grosor de la piel de la nariz; en piel gruesa la punta queda menos definida. Los cambios pequeños pueden no notarse para otras personas.",
    "contra": "Desarrollo facial incompleto, uso de cocaína u otras drogas inhaladas, expectativas no realistas o preocupación excesiva por un detalle mínimo.",
    "title": "Rinoplastia (cirugía estética y funcional de la nariz)",
    "what": "Es una cirugía que cambia la forma, el tamaño y las proporciones de la nariz. Puede combinarse con la corrección de problemas para respirar (tabique o cornetes).",
    "who": "Personas que terminaron su desarrollo facial (en general desde los 16 a 18 años) que desean corregir giba, desviación, punta caída o ancha, o secuelas de golpes, con expectativas acordes a su cara.",
    "how": "Con anestesia local y sedación o anestesia general. Se trabaja por incisiones dentro de la nariz (técnica cerrada) o con una pequeña incisión en la columela (técnica abierta). Se remodelan huesos y cartílagos, y pueden usarse injertos de cartílago propio del tabique, de la oreja o de la costilla. Al terminar se coloca una férula y, si hace falta, tapones.",
    "risks": [
      "Sangrado nasal que puede requerir nuevos tapones.",
      "Moretones e hinchazón alrededor de los ojos.",
      "Irregularidades, asimetrías o desviación visibles o palpables en el dorso o la punta.",
      "Dificultad para respirar, temporal por hinchazón o permanente por cicatrices internas (sinequias).",
      "Perforación del tabique.",
      "Cambios en el olfato o en la sensibilidad de la punta.",
      "Molestias o cicatriz en el sitio de donde se toma cartílago (oreja o costilla).",
      "Hundimiento del dorso, punta caída o exceso de tejido sobre la punta, que pueden requerir otra cirugía.",
      "Adormecimiento de los dientes de arriba o del labio superior durante semanas.",
      "Lagrimeo o molestias al usar anteojos durante el primer tiempo.",
      "Si se toma cartílago de costilla: cicatriz en el pecho y, muy raramente, neumotórax.",
      "Muy raros pero graves: alteraciones de la visión o salida de líquido cefalorraquídeo por la nariz.",
      "La punta queda hinchada mucho tiempo: el resultado final puede tardar 12 a 18 meses, más en piel gruesa. Alrededor de 1 de cada 10 pacientes necesita una cirugía de retoque."
    ],
    "alt": "Rinomodelación con ácido hialurónico (solo en casos muy seleccionados, sin reducir tamaño ni corregir la respiración) o no operarse.",
    "post": "Reposo con la cabeza elevada y compresas frías alrededor de los ojos. No sonarme la nariz con fuerza las primeras semanas. No apoyar anteojos sobre la nariz durante 4 a 6 semanas. Protegerme del sol y evitar deportes de contacto."
  },
  "blefaro": {
    "title": "Blefaroplastia (cirugía de párpados)",
    "limits": "No elimina las patas de gallo ni las ojeras oscuras, no levanta una ceja caída (eso requiere otra cirugía) y no cambia la forma de los ojos propia de cada etnia.",
    "contra": "Ojo seco importante sin tratar, glaucoma u otras enfermedades de los ojos sin control, problemas de tiroides activos, presión arterial no controlada, expectativas no realistas.",
    "what": "Es una cirugía que retira el exceso de piel, músculo o bolsas de grasa de los párpados superiores, inferiores o ambos, para mejorar el aspecto cansado y, a veces, el campo visual cuando la piel del párpado superior cae sobre las pestañas.",
    "who": "Personas con piel sobrante en los párpados superiores o bolsas en los inferiores, con ojos sanos y expectativas realistas. Antes conviene un control oftalmológico.",
    "how": "Con anestesia local y sedación o anestesia general. En el párpado superior la incisión sigue el pliegue natural; en el inferior se hace debajo de las pestañas o por dentro del párpado (sin cicatriz visible). Se retira o reacomoda la piel y la grasa y se cierra con puntos finos.",
    "risks": [
      "Ojo seco, ardor, lagrimeo o sensibilidad a la luz, en general temporales.",
      "Dificultad para cerrar bien los ojos (lagoftalmos), temporal o, raramente, permanente.",
      "Párpado inferior separado del ojo o hacia abajo (ectropión) que puede requerir otra cirugía.",
      "Asimetría, resultado hundido si se retira demasiada grasa, o piel sobrante.",
      "Hematoma detrás del ojo y **pérdida de la visión**: muy rara pero grave; requiere atención inmediata.",
      "Visión doble o borrosa por unos días.",
      "Cicatrices visibles o pequeños quistes en la línea de sutura."
    ],
    "alt": "Tratamientos sin cirugía (toxina, rellenos en ojeras, láser), cirugía de cejas si el problema es la ceja caída, o no operarse.",
    "post": "Compresas frías y cabeza elevada los primeros días. Usar las gotas y pomadas indicadas. No frotarse los ojos. No usar lentes de contacto ni maquillaje en los ojos durante 2 semanas. Usar anteojos de sol. Retiro de puntos a los 5 a 7 días.",
    "extra": "**Urgencia:** si aparece dolor intenso en el ojo, hinchazón que aumenta rápido o pérdida de visión, consultar de inmediato."
  },
  "mastopexia": {
    "title": "Mastopexia (levantamiento de mamas)",
    "limits": "No aumenta de forma importante el volumen (para eso se combina con implantes). Con el tiempo, la gravedad, el peso y los embarazos vuelven a hacer caer las mamas.",
    "contra": "Embarazo o lactancia, planes de embarazo cercanos, nódulos mamarios sin estudiar, tabaquismo activo, expectativas no realistas sobre las cicatrices.",
    "what": "Es una cirugía que levanta y da forma a las mamas caídas, retirando piel sobrante y reubicando la areola y el pezón más arriba. Puede combinarse con implantes si se quiere más volumen.",
    "who": "Mujeres con mamas caídas por embarazos, lactancia, bajada de peso o la edad, con peso estable y estudios mamarios al día.",
    "how": "Con anestesia general. Según el grado de caída, la cicatriz puede quedar solo alrededor de la areola, alrededor de la areola y vertical hacia abajo, o con forma de ancla (también en el surco). Se reacomoda la glándula, se sube la areola y se retira la piel sobrante.",
    "risks": [
      "Cicatrices permanentes en la mama, que pueden ensancharse o engrosarse.",
      "Pérdida parcial o total de la areola o el pezón por falta de circulación, sobre todo en fumadoras.",
      "Cambios de sensibilidad en el pezón o la mama, temporales o permanentes.",
      "Asimetría de forma, tamaño o altura de las areolas.",
      "Dificultad o imposibilidad para amamantar en el futuro.",
      "Necrosis de grasa (endurecimientos) que puede confundirse con nódulos en estudios futuros.",
      "Si se combina con implantes, se suman todos los riesgos de los implantes."
    ],
    "alt": "Sostenes con soporte, implantes solos (si la caída es leve), o no operarse.",
    "post": "Usar sostén quirúrgico día y noche durante 4 a 6 semanas. No levantar peso ni los brazos de golpe durante 3 a 4 semanas. Dormir boca arriba. Mantener los controles y los estudios mamarios de rutina."
  },
  "reduccion": {
    "title": "Reducción mamaria",
    "limits": "No garantiza un tamaño exacto. Las mamas pueden cambiar de nuevo con el peso, los embarazos o la edad. Deja cicatrices permanentes.",
    "contra": "Embarazo o lactancia, nódulos sin estudiar, obesidad importante sin control, tabaquismo activo, diabetes no controlada.",
    "what": "Es una cirugía que disminuye el tamaño y el peso de las mamas retirando glándula, grasa y piel, y sube la areola. Además de lo estético, suele aliviar dolor de espalda, cuello y hombros, marcas del sostén e irritación debajo de las mamas.",
    "who": "Mujeres con mamas grandes que causan molestias físicas o limitaciones, con peso estable y estudios mamarios al día.",
    "how": "Con anestesia general. La cicatriz suele ser alrededor de la areola, vertical y, a veces, en el surco (forma de ancla). El tejido retirado se envía a estudio. Pueden dejarse drenajes.",
    "risks": [
      "Cicatrices largas y permanentes, que pueden ensancharse o engrosarse.",
      "Pérdida parcial o total de la areola o el pezón, más frecuente en reducciones grandes y en fumadoras; puede requerir injertos.",
      "Pérdida o cambio de la sensibilidad del pezón.",
      "Imposibilidad de amamantar en el futuro.",
      "Asimetría de tamaño o forma; tejido sobrante a los costados.",
      "Necrosis de grasa, apertura de la herida en la unión de las cicatrices.",
      "El estudio del tejido puede mostrar hallazgos que requieran controles o tratamiento."
    ],
    "alt": "Sostenes de soporte, fisioterapia, bajar de peso, liposucción en casos seleccionados, o no operarse.",
    "post": "Sostén quirúrgico día y noche 4 a 6 semanas. Cuidar los drenajes. No levantar peso ni hacer ejercicio intenso durante 4 a 6 semanas. Dormir boca arriba."
  },
  "otoplastia": {
    "title": "Otoplastia (cirugía de orejas)",
    "limits": "No cambia la audición. Puede no lograr una simetría perfecta, porque las orejas casi nunca son iguales.",
    "contra": "Infección en la zona, cartílago todavía en desarrollo (en general antes de los 5 o 6 años), expectativas no realistas.",
    "what": "Es una cirugía que acerca a la cabeza las orejas separadas (\"en asa\") o corrige su forma o tamaño, remodelando el cartílago.",
    "who": "Niños desde los 5 o 6 años y adultos con orejas prominentes o deformadas. En menores, firman los padres o tutores y se tiene en cuenta la opinión del niño.",
    "how": "Con anestesia local (con o sin sedación) o general en niños. La incisión se hace detrás de la oreja. Se remodela el cartílago con puntos internos o pequeñas resecciones. Se coloca un vendaje en la cabeza.",
    "risks": [
      "Hematoma debajo de la piel de la oreja, que debe drenarse rápido para evitar deformidades.",
      "Infección del cartílago (condritis), que puede deformar la oreja.",
      "Que la oreja vuelva a separarse parcialmente, o asimetría entre ambas.",
      "Corrección exagerada (oreja demasiado pegada) o forma poco natural.",
      "Puntos internos que se notan o salen por la piel.",
      "Cicatriz gruesa o queloide detrás de la oreja.",
      "Dolor o sensibilidad al frío durante meses."
    ],
    "alt": "Moldeadores en recién nacidos (primeras semanas de vida), peinados que cubran las orejas, o no operarse.",
    "post": "Mantener el vendaje los días indicados. Después, usar una vincha día y noche y luego solo de noche durante 4 a 6 semanas. No dormir de costado sobre la oreja. Evitar deportes de contacto 6 semanas.",
    "extra": "**Urgencia:** si aparece dolor intenso o que aumenta debajo del vendaje, consultar de inmediato."
  },
  "bbl": {
    "title": "Lipoinyección de glúteos (gluteoplastia con grasa propia)",
    "limits": "Una parte de la grasa se reabsorbe y el volumen final puede ser menor que el esperado. No corrige la flacidez importante de la piel. El volumen posible depende de la grasa que tenga para donar.",
    "contra": "Poca grasa disponible, obesidad importante, trombosis previa sin evaluación, enfermedades graves del corazón o los pulmones, tabaquismo activo, expectativas no realistas.",
    "what": "Es una cirugía que aumenta y da forma a los glúteos con grasa propia, aspirada por liposucción de otras zonas (abdomen, flancos, espalda, muslos), purificada y luego inyectada.",
    "who": "Personas con buena salud, peso estable y suficiente grasa en otras zonas, que entienden los riesgos propios de este procedimiento.",
    "how": "Con anestesia general o raquídea con sedación. Primero se hace la liposucción. Después la grasa se inyecta **solo en el tejido subcutáneo, nunca en el músculo**, con cánulas de un solo orificio de 4,1 mm o más, siempre en movimiento y sin apuntar hacia abajo. Se recomienda guiarse con ecografía. Es una cirugía de alto riesgo si no se respetan estas reglas.",
    "risks": [
      "**Embolia grasa:** si la grasa entra en las venas grandes del glúteo puede viajar al corazón y los pulmones y causar la muerte. Es la complicación más grave de este procedimiento y la razón de las reglas de seguridad.",
      "Reabsorción de parte de la grasa, con pérdida de volumen y necesidad de otra sesión.",
      "Asimetría, irregularidades, hundimientos o bultos.",
      "Necrosis de grasa, quistes de aceite o endurecimientos; infección o abscesos.",
      "Lesión del nervio ciático (dolor o adormecimiento en la pierna), muy poco frecuente.",
      "Todos los riesgos de la liposucción en las zonas donantes (ver ese consentimiento)."
    ],
    "alt": "Prótesis de glúteos, ejercicio para ganar volumen muscular, o no operarse. No se recomiendan rellenos no autorizados (biopolímeros, silicona líquida), que causan daños graves.",
    "post": "No sentarse ni acostarse boca arriba sobre los glúteos durante 2 a 3 semanas (usar almohadón especial si se indica). Usar la faja. Caminar desde el primer día. Cumplir la prevención de trombosis.",
    "extra": "**Este procedimiento lleva siempre también el consentimiento de liposucción.** Consultar de urgencia si aparece falta de aire, dolor en el pecho, confusión o desmayo."
  },
  "protesis_glut": {
    "title": "Prótesis de glúteos (gluteoplastia con implantes)",
    "limits": "No mejora la celulitis ni la flacidez de la piel. Los implantes no son para toda la vida. El resultado depende de la forma de la pelvis y de los músculos.",
    "contra": "Infección activa, poca cobertura de tejido, embarazo, enfermedades del sistema inmune, expectativas no realistas, no aceptar la posibilidad de retirar los implantes.",
    "what": "Es una cirugía que aumenta el volumen y la proyección de los glúteos colocando implantes de silicona sólida o gel cohesivo, en general dentro del músculo o debajo de él.",
    "who": "Personas con poca grasa para una lipoinyección o que prefieren implantes, con buena salud y expectativas realistas.",
    "how": "Con anestesia general o raquídea. Se hace una incisión en el pliegue entre los glúteos (o en otra zona según la técnica), se crea un bolsillo dentro o debajo del músculo y se coloca el implante. Pueden dejarse drenajes.",
    "risks": [
      "Apertura de la herida, más frecuente que en otras cirugías por la zona y la presión al sentarse.",
      "Infección, que puede obligar a retirar el implante.",
      "Seroma o hematoma alrededor del implante.",
      "Desplazamiento, rotación o implante visible o palpable; asimetría.",
      "Contractura capsular (endurecimiento alrededor del implante).",
      "Lesión del nervio ciático (dolor, adormecimiento o debilidad en la pierna).",
      "Dolor al sentarse durante semanas o meses.",
      "Necesidad de futuras cirugías para cambiar o retirar los implantes."
    ],
    "alt": "Lipoinyección de glúteos con grasa propia, ejercicio, o no operarse. No se recomiendan rellenos no autorizados (biopolímeros, silicona líquida).",
    "post": "No sentarse sobre los glúteos durante 2 a 3 semanas. Dormir boca abajo o de costado. Usar la faja. Cuidar mucho la higiene de la herida. Caminar desde el primer día y cumplir la prevención de trombosis. No hacer ejercicio de piernas y glúteos durante 6 a 8 semanas.",
    "extra": "Me entregaron la **tarjeta del implante** con marca, modelo, tamaño y lote."
  }
};

export const INJECTABLE_PRE = "Si mi médico lo autoriza, suspender aspirina, antiinflamatorios, omega 3, vitamina E y ginkgo unos 7 días antes para disminuir los moretones. No tomar alcohol el día anterior. Avisar si tuve herpes en la zona, si estoy con alguna infección, si me hice o me voy a hacer un tratamiento dental o si recibí o voy a recibir una vacuna en las 2 semanas cercanas al tratamiento. Venir sin maquillaje en la zona.";

export const INJECTABLE_GENERAL_RISKS: string[] = [
  "Dolor, ardor, enrojecimiento, hinchazón y moretones en los puntos de aplicación, que en general duran pocos días.",
  "Infección en la zona tratada, que puede requerir antibióticos u otros tratamientos.",
  "Reacción alérgica al producto o al anestésico local, desde leve hasta, muy raramente, grave.",
  "Reactivación de herpes en la boca o la cara.",
  "Asimetría, resultado distinto del que esperaba o necesidad de un retoque.",
  "El resultado es temporal: para mantenerlo hacen falta nuevas sesiones, con nuevo costo."
];

export const INJECTABLES: Record<string, InjectableInfo> = {
  "toxina": {
    "title": "Toxina botulínica",
    "what": "La toxina botulínica es un medicamento que relaja de forma temporal los músculos donde se inyecta. Se usa para suavizar las arrugas de expresión de la frente, el entrecejo y las patas de gallo, y en otras zonas que indique el médico (por ejemplo para el bruxismo o la sudoración excesiva).",
    "how": "Se aplican pequeñas inyecciones con una aguja muy fina en puntos elegidos según mis músculos. Dura pocos minutos y no necesita anestesia, aunque se puede usar frío o crema anestésica. El efecto empieza a los 3 a 7 días, es máximo a las 2 semanas y dura en general 3 a 6 meses.",
    "limits": "No da volumen ni rellena surcos. No borra las arrugas profundas que se ven con la cara quieta (para eso pueden hacer falta otros tratamientos). El efecto es temporal.",
    "contra": "Embarazo o lactancia; miastenia gravis u otras enfermedades de los nervios o los músculos (ELA, Lambert-Eaton); infección en la zona; alergia a la toxina o a la albúmina; uso de ciertos antibióticos (aminoglucósidos) u otros medicamentos que afecten los músculos.",
    "risks": [
      "Dolor de cabeza los primeros días.",
      "Caída del párpado o de la ceja (ptosis), temporal, que puede durar varias semanas.",
      "Cejas demasiado elevadas o con forma no deseada, o expresión \"congelada\".",
      "Si se trata la parte baja de la cara: sonrisa asimétrica o dificultad para beber o pronunciar, temporal.",
      "Visión doble u ojo seco (poco frecuente).",
      "Síntomas parecidos a una gripe leve.",
      "Con dosis frecuentes o altas, el cuerpo puede crear defensas y el producto deja de hacer efecto.",
      "Muy raro: que el efecto se extienda lejos de la zona, con debilidad, dificultad para tragar o respirar. Es una urgencia."
    ],
    "alt": "Rellenos, láser, peeling, cremas con retinoides o no hacer ningún tratamiento.",
    "post": "No acostarme ni agachar la cabeza durante 4 horas. No masajear ni frotar la zona ese día. Evitar ejercicio intenso, sauna y calor ese día. Mover los músculos tratados (fruncir, levantar las cejas) en las primeras horas si me lo indican. Control a los 15 días para ver si hace falta un retoque.",
    "alarm": "Consultar de urgencia si aparece dificultad para tragar, hablar o respirar, o debilidad general."
  },
  "ah": {
    "title": "Relleno con ácido hialurónico",
    "what": "El ácido hialurónico es un gel que el cuerpo reabsorbe con el tiempo. Se usa para dar volumen o hidratar labios, pómulos, surcos, ojeras, mentón, mandíbula o nariz, según lo que acordemos.",
    "how": "Se inyecta con aguja fina o con cánula (aguja de punta roma), en general con anestésico local en el mismo producto o en crema. El resultado se ve enseguida, pero la hinchazón tarda unos días en bajar. Dura en general 6 a 18 meses, según la zona y el producto. Si hace falta, el gel se puede disolver con una enzima llamada hialuronidasa.",
    "limits": "No tensa la piel flácida ni reemplaza un lifting. No corrige las arrugas de expresión como la toxina. Poner demasiado producto puede dar un aspecto poco natural.",
    "contra": "Embarazo o lactancia; infección o herpes activo en la zona; enfermedades autoinmunes activas; alergia al ácido hialurónico o a la lidocaína; reacciones graves a rellenos anteriores; relleno permanente previo en la misma zona.",
    "risks": [
      "Bultos, nódulos o irregularidades, que pueden necesitar masaje, hialuronidasa u otro tratamiento.",
      "Color azulado debajo de la piel si el gel queda muy superficial (efecto Tyndall), sobre todo en ojeras.",
      "Hinchazón prolongada o que va y viene, sobre todo en ojeras y labios.",
      "Desplazamiento del producto fuera de la zona tratada.",
      "Reacciones inflamatorias o nódulos tardíos, incluso meses después, a veces después de una infección o una vacuna.",
      "**Oclusión vascular:** si el gel entra o comprime un vaso sanguíneo puede causar pérdida de piel (necrosis) y cicatrices.",
      "**Pérdida de la visión**, a veces permanente, o, muy raramente, un accidente cerebrovascular. Es muy poco frecuente pero muy grave."
    ],
    "alt": "Bioestimuladores, grasa propia, toxina botulínica, tratamientos de la piel o no hacer ningún tratamiento.",
    "post": "Aplicar frío suave las primeras horas. No masajear salvo que me lo indiquen. Evitar ejercicio intenso, sauna, calor y alcohol durante 24 a 48 horas. No maquillarme durante 12 horas. Dormir boca arriba la primera noche. Control a los 15 a 21 días.",
    "alarm": "**Consultar de urgencia** si aparece dolor intenso, piel blanca, violácea o con manchas tipo red, o cualquier alteración de la visión. Cada minuto cuenta."
  },
  "bio": {
    "title": "Bioestimuladores de colágeno",
    "what": "Los bioestimuladores (hidroxiapatita de calcio, ácido poliláctico, policaprolactona u otros) son productos que estimulan a la piel a fabricar su propio colágeno. Se usan para mejorar la firmeza y la calidad de la piel de la cara, el cuello, el escote u otras zonas.",
    "how": "Se inyectan con aguja o cánula, en general con anestésico local. El resultado es progresivo: se nota a los 2 o 3 meses y suelen hacer falta 2 o 3 sesiones separadas. Dura en general 1 a 2 años o más, según el producto.",
    "limits": "No da un resultado inmediato. No reemplaza un lifting cuando la flacidez es importante. **A diferencia del ácido hialurónico, estos productos no se pueden disolver** si el resultado no gusta.",
    "contra": "Embarazo o lactancia; infección o herpes activo; enfermedades autoinmunes; tendencia a queloides o granulomas; alergia a alguno de los componentes; relleno permanente en la zona.",
    "risks": [
      "Nódulos o pequeños bultos palpables o visibles, que pueden aparecer semanas o meses después y requerir medicamentos o, raramente, cirugía.",
      "Granulomas (reacción inflamatoria del cuerpo al producto), poco frecuentes y de difícil tratamiento.",
      "Irregularidades o resultado desparejo.",
      "**Oclusión vascular** con pérdida de piel, o pérdida de la visión, muy poco frecuentes pero graves. No hay un producto que lo disuelva."
    ],
    "alt": "Ácido hialurónico, hilos, láser, radiofrecuencia, ultrasonido focalizado, cirugía o no hacer ningún tratamiento.",
    "post": "Si me indican masajes (por ejemplo con ácido poliláctico: 5 minutos, 5 veces por día, durante 5 días), hacerlos. Evitar ejercicio intenso, sauna y calor durante 24 a 48 horas. Volver a las sesiones y controles indicados.",
    "alarm": "**Consultar de urgencia** si aparece dolor intenso, piel blanca o violácea, o alteración de la visión."
  },
  "hilos": {
    "title": "Hilos tensores",
    "what": "Los hilos tensores son hilos reabsorbibles (polidioxanona, ácido poliláctico, policaprolactona u otros) que se colocan debajo de la piel para levantar levemente los tejidos y estimular colágeno. Se usan en la cara, el cuello y otras zonas con flacidez leve a moderada.",
    "how": "Con anestesia local, se introducen los hilos con agujas o cánulas desde pequeños puntos de entrada. Dura en general 30 a 60 minutos. El efecto de levantamiento se ve enseguida y mejora con las semanas; dura en general 6 a 18 meses.",
    "limits": "El levantamiento es modesto y temporal. No reemplaza un lifting quirúrgico cuando la flacidez es importante.",
    "contra": "Flacidez muy importante o piel muy fina; embarazo o lactancia; infección o herpes activo; enfermedades autoinmunes; tendencia a queloides; trastornos de la coagulación.",
    "risks": [
      "Hoyuelos, pliegues o irregularidades en la piel, en general temporales.",
      "Hilo visible o palpable debajo de la piel, o que sale por la piel (extrusión) y hay que retirar.",
      "Dolor o tirantez al abrir la boca o al gesticular durante unos días.",
      "Asimetría o efecto que dura menos de lo esperado.",
      "Lesión de un nervio o de la glándula de la saliva (parótida), muy poco frecuente."
    ],
    "alt": "Bioestimuladores, rellenos, ultrasonido focalizado, radiofrecuencia, lifting quirúrgico o no hacer ningún tratamiento.",
    "post": "Dormir boca arriba con la cabeza elevada 1 semana. No abrir mucho la boca, no masticar alimentos duros y no hacer gestos exagerados durante 1 a 2 semanas. No masajear la cara ni hacer tratamientos faciales o dentales durante 2 a 3 semanas. Evitar ejercicio intenso y sauna 1 semana.",
    "alarm": "Consultar si aparece dolor que aumenta, fiebre, enrojecimiento o secreción en los puntos de entrada."
  }
};

export const SURGICAL_PROTOCOLS: ProtocolInfo[] = [
  {
    "t": "Colecistectomía laparoscópica",
    "pos": "Decúbito dorsal, anti-Trendelenburg con lateralización izquierda. Cirujano a la izquierda del paciente (técnica americana) o entre las piernas (técnica francesa).",
    "steps": [
      "Asepsia y antisepsia, colocación de campos. Profilaxis antibiótica: ______.",
      "Neumoperitoneo con ☐ aguja de Veress ☐ técnica abierta (Hasson) umbilical, presión ______ mmHg. Trocar de 10 mm umbilical y óptica de ______°.",
      "Trocares accesorios bajo visión directa: epigástrico 10 mm y ______ de 5 mm en hipocondrio derecho.",
      "Tracción cefálica del fondo vesicular y lateral del infundíbulo. Disección del triángulo hepatocístico hasta lograr la **visión crítica de seguridad** (solo 2 estructuras entrando en la vesícula, tercio inferior de la placa cística liberado).",
      "Clipado y sección del conducto cístico (______ clips) y de la arteria cística (______ clips). Colangiografía intraoperatoria ☐ No ☐ Sí: ______.",
      "Colecistectomía retrógrada del lecho hepático con ☐ electrobisturí ☐ ______. Hemostasia y control de bilirragia. Lavado ☐ y aspiración.",
      "Extracción de la vesícula en bolsa ☐ por el orificio ______. Drenaje ☐ No ☐ Sí. Evacuación del neumoperitoneo bajo visión, cierre de aponeurosis de orificios ≥ 10 mm y piel con ______."
    ],
    "group": "Cirugía general"
  },
  {
    "t": "Apendicectomía laparoscópica",
    "pos": "Decúbito dorsal, brazo izquierdo junto al cuerpo, Trendelenburg con lateralización izquierda. Cirujano a la izquierda del paciente.",
    "steps": [
      "Asepsia y antisepsia, colocación de campos. Profilaxis antibiótica: ______. Sonda vesical ☐ / vaciado vesical previo ☐.",
      "Neumoperitoneo por técnica ______ umbilical, presión ______ mmHg. Trocares: umbilical 10–12 mm, suprapúbico 5 mm y fosa ilíaca izquierda 5 mm.",
      "Exploración de la cavidad. Hallazgos del apéndice: ☐ congestivo ☐ flegmonoso ☐ gangrenoso ☐ perforado. Líquido libre / absceso: ______.",
      "Sección del mesoapéndice con ☐ electrocoagulación bipolar ☐ clips ☐ sellador.",
      "Ligadura de la base apendicular con ☐ 2 endoloops ☐ grapadora ☐ clips; sección entre ligaduras. Extracción en bolsa.",
      "Aspiración de fondos de saco ☐ y lavado ☐. Drenaje ☐ No ☐ Sí. Cierre de aponeurosis umbilical y piel con ______."
    ],
    "group": "Cirugía general"
  },
  {
    "t": "Hernioplastia inguinal (Lichtenstein)",
    "pos": "Decúbito dorsal. Lado: ☐ derecho ☐ izquierdo (marcado en la piel antes de la cirugía).",
    "steps": [
      "Asepsia y antisepsia, colocación de campos. Anestesia ☐ local + sedación ☐ raquídea ☐ general.",
      "Incisión inguinal de ______ cm paralela al ligamento inguinal. Apertura de la aponeurosis del oblicuo mayor respetando el nervio ilioinguinal.",
      "Disección y rodeo del cordón espermático (ligamento redondo en la mujer). Identificación de nervios ilioinguinal, iliohipogástrico y rama genital del genitofemoral.",
      "Hernia ☐ indirecta ☐ directa ☐ mixta ☐ femoral. Tratamiento del saco: ☐ invaginación ☐ resección y ligadura. Contenido: ______.",
      "Colocación de malla de ______ de ______ x ______ cm, fijada al ligamento inguinal con sutura continua de ______ y al tendón conjunto con ______, con cola por fuera del cordón.",
      "Hemostasia. Cierre de la aponeurosis del oblicuo mayor con ______, celular y piel con ______."
    ],
    "group": "Cirugía general"
  },
  {
    "t": "Hernioplastia umbilical / eventroplastia",
    "pos": "Decúbito dorsal.",
    "steps": [
      "Asepsia y antisepsia, colocación de campos.",
      "Incisión ☐ periumbilical ☐ sobre cicatriz previa de ______ cm. Disección del saco herniario; defecto aponeurótico de ______ cm.",
      "Contenido: ______. Reducción del contenido ☐ con / ☐ sin resección del saco.",
      "Reparación: ☐ cierre primario (defecto < 1 cm) ☐ malla ☐ onlay ☐ retromuscular ☐ preperitoneal de ______ x ______ cm, fijada con ______.",
      "Hemostasia. Drenaje ☐ No ☐ Sí. Reconstrucción del ombligo ☐. Cierre de celular y piel con ______."
    ],
    "group": "Cirugía general"
  },
  {
    "t": "Cesárea segmentaria",
    "pos": "Decúbito dorsal con lateralización izquierda de 15° (desplazamiento uterino). Sonda vesical.",
    "steps": [
      "Asepsia y antisepsia abdominal, colocación de campos. Profilaxis antibiótica antes de la incisión: ______.",
      "Incisión ☐ Pfannenstiel ☐ mediana infraumbilical. Apertura de aponeurosis, separación de rectos y apertura del peritoneo parietal.",
      "Histerotomía segmentaria transversa ☐ arciforme. Extracción fetal en presentación ______ a las ______ h: sexo ______, Apgar ______ / ______, peso ______ g. Clampeo del cordón ☐ tardío ☐ inmediato.",
      "Oxitocina ______ UI. Alumbramiento ☐ dirigido ☐ manual, placenta completa ☐. Revisión de la cavidad uterina.",
      "Histerorrafia en ☐ uno ☐ dos planos con ______. Revisión de anexos ☐. Ligadura tubaria ☐ No ☐ Sí (con consentimiento firmado). Hemostasia.",
      "Recuento de gasas y compresas correcto ☐. Cierre de peritoneo ☐, aponeurosis con ______, celular ☐ y piel con ______."
    ],
    "group": "Ginecología y obstetricia"
  },
  {
    "t": "Legrado uterino / AMEU",
    "pos": "Posición ginecológica (litotomía).",
    "steps": [
      "Asepsia y antisepsia vulvovaginal, colocación de campos. Vaciado vesical ☐.",
      "Tacto bimanual: útero ______ de ______ cm, ☐ AVF ☐ RVF. Colocación de espéculo y pinzamiento del labio anterior del cuello.",
      "Histerometría: ______ cm. Dilatación cervical hasta ______ ☐ (con ☐ misoprostol previo).",
      "Evacuación con ☐ AMEU (cánula N° ______) ☐ legra cortante, hasta sensación de cavidad vacía (\"grito uterino\").",
      "Material obtenido: ______, enviado a anatomía patológica ☐. Sangrado: ______ mL. Uterotónicos: ______.",
      "Control de hemostasia y retiro del instrumental. Inmunoglobulina anti-D si es Rh negativo ☐."
    ],
    "group": "Ginecología y obstetricia"
  },
  {
    "t": "Aumento mamario con implantes",
    "pos": "Decúbito dorsal, brazos en abducción a 90° (o según técnica), sentado intraoperatorio posible.",
    "steps": [
      "Marcación preoperatoria con paciente de pie: línea media, surco submamario actual y nuevo (______ cm), ancho de base.",
      "Asepsia y antisepsia, colocación de campos. Infiltración con ______.",
      "Incisión ☐ en surco submamario de ______ cm ☐ periareolar ☐ axilar.",
      "Disección del bolsillo ☐ subglandular ☐ subfascial ☐ submuscular / dual plane, con hemostasia cuidadosa.",
      "Irrigación del bolsillo con ______. Cambio de guantes. Técnica de no contacto ☐ (funda / embudo).",
      "Colocación de implantes (ver tabla). Paciente sentada: control de simetría y posición.",
      "Drenajes ☐ No ☐ Sí. Cierre por planos con ______. Apósitos y sostén quirúrgico."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Liposucción / lipoescultura",
    "pos": "Decúbito dorsal y/o ventral, con cambios de posición protegidos.",
    "steps": [
      "Marcación con paciente de pie: zonas a aspirar, zonas de adherencia (no aspirar) y puertos de entrada.",
      "Asepsia y antisepsia. Incisiones de ______ mm en ______.",
      "Infiltración tumescente: solución ______, volumen total ______ ml.",
      "Liposucción ☐ convencional ☐ asistida por ______ con cánulas de ______ mm, en planos profundo y superficial, en abanico.",
      "Control de simetría y de la uniformidad por palpación (prueba del pellizco).",
      "Cierre de incisiones ☐ con puntos ☐ dejadas abiertas para drenaje. Espumas y faja compresiva."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Abdominoplastia / dermolipectomía",
    "pos": "Decúbito dorsal, con posibilidad de flexión de la mesa (posición de silla de playa).",
    "steps": [
      "Marcación con paciente de pie: línea media, incisión suprapúbica, extensión lateral, ombligo.",
      "Asepsia y antisepsia. Incisión suprapúbica de ______ cm e incisión periumbilical.",
      "Despegamiento del colgajo dermograso hasta ☐ xifoides y rebordes costales ☐ despegamiento limitado (túnel).",
      "Plicatura de rectos ☐ No ☐ Sí, con ______, desde xifoides hasta pubis; diástasis medida ______ cm. Hernia ☐ No ☐ Sí: ______.",
      "Flexión de la mesa, tracción del colgajo y resección del excedente (______ g / cm). Liposucción asociada ☐ No ☐ Sí: ______.",
      "Onfaloplastia (transposición del ombligo). Puntos de tensión progresiva ☐ No ☐ Sí.",
      "Drenajes aspirativos ______ (N.º ______). Cierre por planos (fascia superficial, dermis, intradérmico) con ______. Faja."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Lifting facial (ritidoplastia)",
    "pos": "Decúbito dorsal, cabeza elevada y rotada, protección ocular.",
    "steps": [
      "Marcación de incisiones temporales, pre y retroauriculares y submentoniana si corresponde.",
      "Asepsia. Infiltración con ______.",
      "Despegamiento cutáneo de ______ cm hasta ______.",
      "Manejo del SMAS: ☐ plicatura ☐ SMASectomía ☐ colgajo de SMAS ☐ plano profundo. Platismaplastia ☐ No ☐ Sí.",
      "Identificación y preservación de ramas del nervio facial y del nervio auricular mayor.",
      "Hemostasia minuciosa (control de presión arterial). Redistribución de la piel sin tensión y resección del excedente.",
      "Drenajes ☐ No ☐ Sí. Cierre con ______. Vendaje compresivo suave."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Rinoplastia",
    "pos": "Decúbito dorsal, cabeza en leve extensión.",
    "steps": [
      "Infiltración con ______ y taponamiento con algodones con vasoconstrictor.",
      "Abordaje ☐ cerrado (incisiones intercartilaginosas / marginales) ☐ abierto (incisión transcolumelar).",
      "Dorso: ☐ reducción de giba ósea y cartilaginosa ☐ preservación de dorso. Osteotomías ☐ No ☐ Sí: ______.",
      "Septo: ☐ septoplastia ☐ toma de cartílago para injertos. Cornetes ☐ No ☐ Sí.",
      "Punta: ☐ resección cefálica ☐ suturas ☐ injertos (______). Cartílago de ☐ septo ☐ oreja ☐ costilla.",
      "Cierre con ______. Férulas internas ☐ No ☐ Sí. Taponamiento ☐ No ☐ Sí. Férula externa."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Blefaroplastia",
    "pos": "Decúbito dorsal. Protección corneal.",
    "steps": [
      "Marcación del pliegue y de la piel a resecar con paciente sentada (______ mm de piel remanente).",
      "Infiltración con ______.",
      "Párpado superior: resección de piel ☐ y músculo orbicular. Bolsas grasas ☐ medial ☐ central ☐ resecadas ☐ conservadas.",
      "Párpado inferior: abordaje ☐ subciliar ☐ transconjuntival. Grasa ☐ resecada ☐ redistribuida. Cantopexia ☐ No ☐ Sí.",
      "Hemostasia minuciosa. Control de cierre palpebral.",
      "Cierre con ______. Pomada oftálmica y compresas frías."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Otoplastia",
    "pos": "Decúbito dorsal, cabeza rotada; ambos oídos en el campo.",
    "steps": [
      "Marcación del antihélix a recrear y medición de distancias a la cabeza (superior, media, inferior).",
      "Infiltración con ______. Incisión retroauricular con resección de huso de piel.",
      "Recreación del antihélix con puntos tipo Mustardé (______ puntos de ______) ☐ raspado o incisión del cartílago.",
      "Reducción de la concha ☐ puntos concha-mastoides ☐ resección de cartílago.",
      "Control de simetría. Distancias finales D / I: ______ mm.",
      "Cierre con ______. Vendaje compresivo moldeado."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Mastopexia",
    "pos": "Decúbito dorsal, brazos en abducción; sentado intraoperatorio.",
    "steps": [
      "Marcación de pie: nuevo punto del pezón (______ cm del yugulum), patrón ☐ periareolar ☐ vertical ☐ en T invertida.",
      "Asepsia. Desepitelización del área periareolar.",
      "Pedículo para el complejo areola-pezón: ☐ superior ☐ superomedial ☐ inferior ☐ otro ______.",
      "Remodelación glandular ☐ colgajos ☐ puntos de suspensión. Implante asociado ☐ No ☐ Sí (ver tabla de implantes).",
      "Ascenso del complejo areola-pezón. Control de simetría con paciente sentada. Verificación de circulación del pezón.",
      "Cierre por planos con ______. Drenajes ☐ No ☐ Sí. Sostén quirúrgico."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Reducción mamaria",
    "pos": "Decúbito dorsal, brazos en abducción; sentado intraoperatorio.",
    "steps": [
      "Marcación de pie: nuevo punto del pezón (______ cm), patrón ☐ vertical ☐ en T invertida.",
      "Asepsia. Desepitelización del pedículo.",
      "Pedículo ☐ superior ☐ superomedial ☐ inferior ☐ injerto libre de pezón.",
      "Resección glandular: derecha ______ g, izquierda ______ g. Envío a anatomía patológica ☐ .",
      "Ascenso del complejo areola-pezón, control de circulación y de simetría con paciente sentada.",
      "Drenajes ______. Cierre por planos con ______. Sostén quirúrgico."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Lipoinyección de glúteos",
    "pos": "Decúbito ventral (y dorsal para zonas donantes), cambios protegidos.",
    "steps": [
      "Marcación de zonas donantes y de la forma glútea buscada, con paciente de pie.",
      "Liposucción de zonas donantes (ver protocolo de liposucción). Volumen total aspirado ______ ml.",
      "Procesamiento de la grasa ☐ decantación ☐ filtrado ☐ lavado. Grasa útil ______ ml.",
      "**Inyección solo subcutánea** con cánula de un orificio de ______ mm (≥ 4,1 mm), en movimiento, sin dirección hacia abajo, por múltiples entradas. Guía ecográfica ☐ Sí ☐ No.",
      "Volumen inyectado: derecho ______ ml, izquierdo ______ ml. Plano verificado ☐ .",
      "Cierre de incisiones. Faja. Indicación de no apoyar los glúteos."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Prótesis de glúteos",
    "pos": "Decúbito ventral, protección de puntos de apoyo.",
    "steps": [
      "Marcación del bolsillo y de la incisión con paciente de pie.",
      "Asepsia rigurosa (zona interglútea). Incisión ☐ interglútea ☐ otra: ______.",
      "Disección del bolsillo ☐ intramuscular ☐ submuscular ☐ subfascial, protegiendo el nervio ciático.",
      "Irrigación del bolsillo. Cambio de guantes. Colocación de implantes (ver tabla). Control de simetría.",
      "Drenajes ☐ No ☐ Sí. Cierre por planos con ______. Apósito y faja."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Braquioplastia",
    "pos": "Decúbito dorsal, brazos en abducción 90°.",
    "steps": [
      "Marcación con brazos en abducción: incisión ☐ en surco bicipital medial ☐ posterior; extensión axilar ☐ No ☐ Sí.",
      "Asepsia. Liposucción asociada ☐ No ☐ Sí (______ ml).",
      "Resección del excedente cutáneo-graso con preservación del nervio cutáneo medial del antebrazo y de los linfáticos (plano superficial).",
      "Resección: derecha ______ g, izquierda ______ g.",
      "Cierre por planos sin tensión con ______. Drenajes ☐ No ☐ Sí. Vendaje o manga compresiva."
    ],
    "group": "Cirugía plástica"
  },
  {
    "t": "Injertos y colgajos (cobertura cutánea)",
    "pos": "Según la zona receptora y donante.",
    "steps": [
      "Preparación del lecho: desbridamiento, hemostasia. Tamaño del defecto ______ cm. Muestra a patología / cultivo ☐ .",
      "Técnica: ☐ injerto de piel parcial (dermatomo, espesor ______ mm, mallado ☐ No ☐ Sí) ☐ injerto de piel total ☐ colgajo ______.",
      "Zona donante: ______. Cierre / cobertura de la zona donante con ______.",
      "Fijación del injerto con ______. Apósito de compresión ☐ tie-over ☐ presión negativa.",
      "Colgajo: pedículo ______, control de circulación al final ☐ .",
      "Apósitos e inmovilización de la zona según corresponda."
    ],
    "group": "Cirugía plástica"
  }
];
