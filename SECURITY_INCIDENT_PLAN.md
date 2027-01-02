# Plan ante un incidente de seguridad

Qué hacer si se filtra una clave, alguien entra donde no debe o se pierden datos. Vale para Paraguay y Brasil.

> **Borrador.** Falta la revisión de un abogado y completar lo que está entre `[corchetes]`.
> Este archivo no lleva claves, correos ni datos de pacientes. El registro de cada incidente tampoco va en GitHub.

## Quién hace qué

| Tarea | Responsable |
|---|---|
| Decide, corta accesos y avisa | `[RESPONSABLE]` |
| Reemplazo si no está | `[SUPLENTE]` |
| Consulta legal | `[ABOGADO PY]` / `[ABOGADO BR]` |
| Canal para recibir avisos | `[CORREO DE CONTACTO]` |

## Dónde están los datos

| Lugar | Qué hay | Quién puede cortar el acceso |
|---|---|---|
| Equipo y Google Drive de cada médico | Historias clínicas, fotos, cobros | El médico, desde su cuenta de Google |
| PDF enviados por WhatsApp con enlace | El documento enviado | El médico, desde su Drive |
| Cloudflare KV `LICENSES` | Correo, plan, fechas, cantidad de pacientes, uso de IA | Vitafolio |
| Cloudflare KV `FEEDBACK` | Mensajes de Ayuda | Vitafolio |
| Cloudflare (variables) | Clave de Gemini, lista de administradores | Vitafolio |
| Google Cloud | Acceso con Google y clave para elegir archivos | Vitafolio |
| GitHub | Código (sin claves ni datos) | Vitafolio |

Vitafolio no tiene copia de las historias clínicas. Si el problema es en la cuenta o el equipo de un médico, él avisa a sus pacientes y Vitafolio lo ayuda.

## 1. Primera hora: contener

1. Anotar la hora en que se supo y cómo. **Desde ahí corren los plazos legales.**
2. Guardar pruebas antes de borrar nada: capturas y registros de Cloudflare, Google Cloud y GitHub.
3. Cortar lo que esté causando el daño:
   - **Versión publicada con una falla:** Cloudflare Pages → Deployments → volver a la versión anterior buena.
   - **Uso raro de la IA:** quitar `GEMINI_API_KEY` en Cloudflare y volver a publicar. La app sigue; solo se apaga la IA del programa.
   - **Cuenta de Cloudflare, Google o GitHub tomada:** cambiar la contraseña, cerrar todas las sesiones y revisar la verificación en dos pasos.
   - **Equipo de un médico perdido o robado:** que quite ese equipo en myaccount.google.com → Seguridad, y a Vitafolio en «Conexiones con apps de terceros».
   - **PDF compartido por error:** que quite el enlace en su Drive, carpeta «Vitafolio - Documentos enviados».

## 2. Primer día: cambiar las claves

Cambiar solo las afectadas. Si hay dudas, todas.

| Clave | Dónde se cambia | Después |
|---|---|---|
| `GEMINI_API_KEY` | Google AI Studio: crear una nueva y borrar la vieja | Cargarla en Cloudflare y volver a publicar |
| Clave para elegir archivos de Drive | Google Cloud → Credenciales | Limitarla al sitio y a la API de Picker; actualizar la app |
| Cliente de acceso con Google | Google Cloud → Credenciales | Revisar los sitios autorizados. No usa secreto |
| Permisos de GitHub y Cloudflare | Configuración de cada cuenta | Quitar apps y llaves que no se usen |
| Claves de IA propias de un médico | En la cuenta del proveedor | Cargarla de nuevo en Configuración |

Los permisos de Google que usa la app vencen en una hora como máximo. Para cortarlos antes, el médico quita el acceso desde su cuenta.

## 3. Primer día: saber el alcance

Completar un registro por incidente en un lugar privado, `[CARPETA PRIVADA]`, y guardarlo **5 años como mínimo** (Brasil lo exige aunque no haya que avisar).

- Fecha y hora: cuándo ocurrió, cuándo se supo y cuándo se cortó.
- Qué pasó y cómo se supo.
- Qué datos: identificación, salud, cobros, claves. ¿Hay menores?
- Cuántas personas, de qué países y qué médicos.
- Riesgo para esas personas.
- Qué se hizo y qué falta.
- A quién se avisó, cuándo y con qué texto. Si no se avisó, por qué.

## 4. Avisar

| País | A quién | Plazo |
|---|---|---|
| **Brasil** (LGPD, Resolución CD/ANPD 15/2024) | ANPD y personas afectadas, si hay riesgo o daño importante. Los datos de salud y de menores suelen entrar | **3 días hábiles** desde que se supo. Los datos que falten, hasta 20 días hábiles después. Los agentes de pequeño porte tienen el doble: confirmar con el abogado si aplica |
| **Paraguay** (Ley 7593/2025) | Agencia Nacional de Protección de Datos Personales y personas afectadas | **72 horas** a la autoridad. La ley se exige por completo desde fines de 2027; conviene cumplirlo desde ahora |

- Si el incidente es de Vitafolio y afecta datos de pacientes, avisar **el mismo día** a los médicos: ellos son los responsables ante sus pacientes.
- Avisar también al proveedor si el origen es suyo (Google, Cloudflare, IA).
- No esperar a saber todo: se avisa con lo confirmado y se completa después.

### Texto para los afectados

> El `[FECHA]` supimos que `[QUÉ PASÓ]`. Pudo afectar estos datos suyos: `[DATOS]`.
> Ya hicimos esto: `[MEDIDAS]`. Le recomendamos: `[QUÉ HACER]`.
> Para preguntas: `[CORREO DE CONTACTO]`.

> Em `[DATA]` soubemos que `[O QUE ACONTECEU]`. Pode ter afetado estes dados seus: `[DADOS]`.
> Já fizemos isto: `[MEDIDAS]`. Recomendamos: `[O QUE FAZER]`.
> Para dúvidas: `[E-MAIL DE CONTATO]`.

## 5. Volver a la normalidad

1. Corregir la causa en un PR aparte y probarlo. No contar la falla en público hasta publicar el arreglo.
2. Revisar que los médicos puedan entrar, sincronizar y ver a sus pacientes.
3. Si se perdieron datos: restaurar desde el respaldo del médico (Configuración → Respaldos → Importar). Une, no borra.
4. A los 7 días: qué falló, qué se cambia y quién lo hace.

## Antes de que pase

- [ ] Verificación en dos pasos en Google, Cloudflare y GitHub.
- [ ] Clave para elegir archivos limitada al sitio y a su API.
- [ ] Límite de gasto en Gemini y alerta de errores en Cloudflare.
- [ ] Probar una restauración con pacientes inventados cada 6 meses.
- [ ] Repasar este plan una vez al año.

## Fuentes

- Brasil: Ley 13.709/2018 (LGPD) y [Resolución CD/ANPD 15/2024](https://www.legisweb.com.br/legislacao/?id=458235).
- Paraguay: Ley 7593/2025, según [Ferrere](https://www.ferrere.com/noticias/paraguay-adopta-su-ley-de-proteccion-de-datos-personales). No se pudo leer el texto oficial: el abogado debe confirmar los plazos.
