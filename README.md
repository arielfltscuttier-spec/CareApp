# CareApp

App para médicos basada en MediGestión PRO 2.0 (que sigue funcionando aparte, sin cambios).
Funciona en PC, tablet y celular (iOS y Android) desde el navegador, con los mismos datos en todos los equipos.

## Cómo se guardan los datos

- Cada equipo guarda los datos en el propio navegador (IndexedDB), así la app funciona **sin internet**.
- Si el médico pulsa **"Conectar Google Drive"**, los datos se copian a una carpeta oculta de la app
  dentro de **su propio Google Drive** (permiso `drive.appdata`: la app no ve el resto de sus archivos).
- Cada paciente es un archivo aparte. Al sincronizar se baja lo nuevo de Drive, se sube lo nuevo del equipo,
  y si el mismo paciente cambió en dos equipos se unen las dos versiones (las consultas, internaciones, etc. se suman por id).
- La sincronización corre al abrir la app, cada minuto, al volver a la pestaña, al recuperar internet y unos segundos después de cada guardado.
- No hay base de datos propia ni servidor con datos de pacientes.

Para pasar los pacientes desde MediGestión: en MediGestión, Configuración > "Descargar respaldo ahora";
en CareApp, Configuración > "Restaurar o importar desde MediGestión" y elegir ese archivo.

## Desarrollo

```
npm install
cp .env.example .env.local   # y completar VITE_GOOGLE_CLIENT_ID
npm run dev                  # http://localhost:5173
npm run build                # genera dist/ (archivos estáticos para publicar)
```

`server.mjs` (heredado de MediGestión) sigue sirviendo `dist/` y la ayuda de IA con `npm start`, pero ya no guarda datos.

## Configurar Google (una sola vez)

Ya está hecho: proyecto de Google Cloud "CareApp" (`gen-lang-client-0164873391`), Drive API activada,
pantalla de consentimiento en modo Prueba y cliente web "CareApp web" con orígenes `http://localhost:5173` y `http://localhost:3000`.
El ID de cliente ya viene puesto en `src/services/googleAuth.ts`. Al publicar la app, agregar su dirección en
"Google Auth Platform > Clientes > CareApp web > Orígenes autorizados de JavaScript".

Pasos de referencia, por si hay que rehacerlo:

1. Entrar a https://console.cloud.google.com y crear un proyecto nuevo, por ejemplo "CareApp".
2. "APIs y servicios" > "Biblioteca": habilitar **Google Drive API**.
3. "APIs y servicios" > "Pantalla de consentimiento de OAuth": tipo **Externo**, nombre de la app, correo de soporte.
   En "Permisos/Alcances" agregar `.../auth/drive.appdata` y `.../auth/userinfo.email`.
   Mientras la app esté "en prueba", agregar en "Usuarios de prueba" los Gmail que la van a usar.
4. "Credenciales" > "Crear credenciales" > "ID de cliente de OAuth" > tipo **Aplicación web**.
   En "Orígenes de JavaScript autorizados" agregar `http://localhost:5173` y, más adelante, la dirección donde se publique la app.
5. Copiar el ID de cliente (termina en `.apps.googleusercontent.com`) en `.env.local` como `VITE_GOOGLE_CLIENT_ID`.
   Este ID no es secreto.

Para venderla a otros médicos hay que pedir a Google la **verificación de la app** (desde la pantalla de consentimiento).

## Pendiente

- IA (Gemini) sin servidor local: cada médico con su clave, o un servicio mínimo.
- Servicio mínimo de licencias para la venta.
- El perfil por defecto (`src/config/doctor.ts`) todavía trae datos de un médico; dejarlo genérico antes de vender.

## Ayuda y buzón de mensajes

Menú Ayuda: preguntas frecuentes (`src/data/helpTopics.ts`) y mensajes de los médicos (mejoras, quejas, preguntas).
Los mensajes van a `functions/api/feedback` (lógica en `feedback-core.mjs`) y se guardan en Cloudflare KV.
La pantalla "Mensajes de médicos" y sus datos son solo para `ADMIN_EMAILS`.

Para encenderlo, en Cloudflare > proyecto careapp > Settings:

- Bindings: un KV llamado `FEEDBACK`. Si falta, usa `LICENSES`. Con `FEEDBACK` solo, la prueba gratis sigue apagada.
- Variables: `ADMIN_EMAILS` (Gmail del administrador) y, opcional, `CONTACT_URL` (enlace wa.me para el botón de WhatsApp).
