# Cortex · versión de prueba

Editor de clips con IA. La página funciona en el navegador de cada persona (sus vídeos no se suben); el servidor solo
sirve la página, hace de puente con Gemini para que nadie tenga que poner su propia clave y descarga
los vídeos de los enlaces (Kick, Twitch, YouTube, TikTok…) con yt-dlp. El `Dockerfile` instala yt-dlp y ffmpeg.

## Variables (Railway → Variables)

| Variable | Obligatoria | Qué es |
|---|---|---|
| `GEMINI_KEY` | sí | Clave de Gemini. Solo vive en el servidor. |
| `ADMIN_PASSWORD` | sí | Contraseña del panel (`/panel`), donde se dan de alta los clippers y se ven sus clips. Es la única que abre el panel: no hay ninguna de reserva en el código. Sin esta variable el panel no abre. |
| `LIMITE_POR_PERSONA` | no | Peticiones a la IA por persona y día (150). |
| `LIMITE_TOTAL` | no | Peticiones a la IA de todos por día (5000). |
| `DESCARGAS_POR_PERSONA` | no | Enlaces que puede descargar cada persona al día (40). |
| `DESCARGAS_A_LA_VEZ` | no | Descargas simultáneas en el servidor (3). |
| `MINUTOS_MAX` | no | Duración máxima, en minutos, del vídeo de un enlace o del trozo que se pide de un vídeo largo (15). Si el enlace es más largo, no se descarga y se dice. |
| `SUBIDAS_MB_POR_PERSONA` | no | Megas de vídeo que puede subir cada persona al día, entre originales y exportados (3000). |
| `CLIPS_POR_PERSONA` | no | Clips que puede registrar cada persona al día, entre abiertos y exportados (300). |
| `MB_IA_POR_PERSONA` / `MB_IA_TOTAL` | no | Megas de vídeo/audio que se mandan a Gemini por persona y por día (400 / 3000). |
| `MIN_VOZ_POR_PERSONA` / `MIN_VOZ_TOTAL` | no | Minutos de subtítulos con ElevenLabs por persona y por día (60 / 600). |
| `ELEVENLABS_KEY` | no | Clave de ElevenLabs para los subtítulos en la nube. |
| `CORTEX_APP_TOKEN` | no | Clave con la que la app de escritorio baja las actualizaciones de `/app/` (si se cambia, hay que cambiarla también en la app). |

Arranca con `npm start`. `GET /healthz` responde `{"ok":true}` si el servidor está vivo. El uso de hoy se ve en el panel.

La IA de la web solo deja usar una lista cerrada de modelos «flash» de Gemini (los baratos; la lista está en `server.js`, `MODELOS`, y tiene que
coincidir con `GEM_MODELS` y `GEM_LITE` de `src/js/038-…`); los demás se contestan como si no existieran. A Gemini solo se le pasa lo que
la página usa (el contenido, la temperatura y la búsqueda de Google). Una petición a la IA solo gasta cupo si la IA contesta bien.

La contraseña falla como mucho 20 veces cada 15 minutos por dirección; cada dirección lleva su cuenta.

## Cómo está hecho Cortex (src/) y cómo se monta

Cortex se entrega como **un solo archivo HTML**, pero se edita por piezas en `src/`:

- `src/pagina/` — cabecera, letras, el cuerpo de la página y sus bloques de texto.
- `src/estilos/estilos.css` — todos los estilos.
- `src/js/NNN-tema.js` — el código, partido por temas en el orden en que va (el número es el orden).
- `src/librerias/` — mp4-muxer y MP4Box (van dentro para exportar sin internet).
- `src/grabador/cortex_grabador.py` — el grabador (va dentro de la página y también suelto).
- `src/orden.json` — en qué orden se juntan las piezas.

Las líneas que solo van en la web o solo en el PC están entre `@@solo-web` / `@@solo-pc` y `@@fin`.

`node build.js` junta las piezas y escribe:

- `public/index.html` — la web, que es también lo que carga la app de clientes (no se edita a mano),
- `prompts.json` — las instrucciones de la IA de esa versión: solo las tiene el servidor (no se edita a mano),
- `app-files/Cortex.html` y `app-files/cortex_grabador.py` — lo que baja la app de escritorio para actualizarse sola (no se editan a mano).

La versión web sale **protegida** (hace falta `npm install` una vez, para acorn y terser):

- Las instrucciones de la IA no van en la página. En `src/js` cada texto que se le manda a la IA va marcado con `cxP` delante
  (`` cxP`Eres un editor…${dato}` ``). Al montar, la web cambia cada texto por su número y los datos, y los textos se guardan en
  `prompts.json`; el servidor pone el texto antes de llamar a la IA. En la versión del PC `cxP` no hace nada (el texto va tal cual).
  Una instrucción nueva: escribirla con `cxP` delante. Sin `cxP`, viajaría en la página a la vista de cualquiera.
- El programa de la página va compactado: sin comentarios y con los nombres internos cambiados. Los nombres «de arriba» (las funciones
  y variables generales) no se tocan, porque los usan los botones de la página y las pruebas.

Cada montaje lleva su número de versión (`<meta name="cortex-build">`); la app solo se actualiza a uno más nuevo.

## Pruebas

`node tests/correr.js` comprueba que lo montado coincide con las piezas y prueba el servidor, la web, el Cortex del PC
(exportar, vista previa, palabras malas, plantillas, giro, vídeo de abajo, chat), el grabador y la app de clientes
(`tests/cliente.test.js`: descarga, instalador e instrucciones de la IA; `app-cliente/test/`: el grabador dentro de la app y la app entera).
Necesita `npm install`, Playwright con Chromium, ffmpeg y Python 3; para la prueba de la app entera, además `npm install` en `app-cliente` y `xvfb-run`. No toca datos de verdad: todo va a carpetas temporales.

## App de Windows para los clientes (`app-cliente/`)

Cortex se reparte como aplicación de Windows. La app (Electron) abre el Cortex de este servidor (pantalla para entrar y, después,
la versión web con sus cuentas, límites e IA), así que las mejoras de la página llegan solas. Además:

- Se presenta al servidor como `CortexApp/versión`. A un navegador normal, `/` le enseña la página de descarga
  (`public/descarga.html`); el panel (`/panel`) y las APIs siguen igual. `WEB_ABIERTA=1` vuelve a dejar entrar con el navegador.
- Trae dentro el grabador y su Python de Windows. Lo arranca escondido en `%LOCALAPPDATA%\Cortex\Grabador`, lo reinicia si se cae,
  lo cambia por la versión nueva cuando la página deja una (si no hay un directo grabándose) y lo para al salir (`grabador.js`).
- La página recibe esa carpeta sin elegir nada: la app se la «suelta» encima y le da el permiso (`darCarpeta` en `main.js`,
  `cxAppDir` en `src/js/078b2-…`).
- Sin menú ni herramientas de desarrollador, una sola ventana, y los enlaces de fuera se abren en el navegador del ordenador.
- Lleva también las ventanas del radar (TikTok y comunidad de X) y la caché de modelos de la app personal.

El instalador (`Cortex-Setup.exe`, unos 165 MB) **se monta solo en Railway** en cada despliegue (primera parte del `Dockerfile`), sin
Windows ni wine, y se sirve en `/descargas/Cortex-Setup.exe`. Si esa parte falla, la web se despliega igual y la página de descarga
dice «Disponible muy pronto». Si se prefiere guardarlo en otro sitio, `INSTALADOR_URL` (un enlace https) manda la descarga allí.
Para montarlo a mano: `cd app-cliente && npm install && npm run instalador` (sale en `app-cliente/dist/`).
Versión de la app: `version` en `app-cliente/package.json`.

| Variable | Qué es |
|---|---|
| `WEB_ABIERTA` | `1` para que los navegadores normales vuelvan a ver Cortex en vez de la página de descarga. |
| `INSTALADOR_URL` | Enlace https al instalador si no se sirve desde aquí. |

## App de escritorio (la personal)

`app-escritorio/` tiene el código de la app (Electron). Cada 30 min mira `/app/version.json` y, si hay un Cortex o un
grabador más nuevos, los deja en `C:\Cortex Grabador` (guarda el anterior como `.anterior`).

## Música viral (solo en el Cortex del PC)

Sección «Música viral» (menú → Biblioteca): las canciones en tendencia en TikTok por país y periodo (lista pública del Centro Creativo
de TikTok), buscador de sonidos y «Usar en mi clip». La lista se guarda en el ordenador (`kv` → `musica`) y se refresca sola
(al entrar si tiene más de 6 h; cada día con Cortex abierto). Código: `src/js/078g-musica-viral.js`.

- **Dos caminos, y si uno falla se prueba el otro.** 1) La app personal (`app-escritorio/musica.js`): una ventana escondida abre la página
  del Centro Creativo y lee lo que TikTok le manda; si la página no hace caso del país, repite su misma petición cambiando país, periodo y hoja.
  El buscador y la ficha de un sonido usan la ventana de TikTok del radar. 2) El grabador (`kind: "musica"` y `"musica_audio"`, versión 44):
  lee la página del Centro Creativo; el buscador, por este camino, busca en YouTube.
- **El audio**: la dirección del propio sonido; si no, la de la ficha del sonido o de un vídeo que lo usa; si no, el sonido de un vídeo
  que lo usa (yt-dlp, se avisa porque puede llevar voces). Se guarda en «Tu música» (la biblioteca de siempre, `music.lib`) con título y artista.
- **En el clip**: bloque «Música» del panel del clip (canción, desde qué segundo empieza y volumen). La canción elegida a mano no la quita
  un cambio de formato ni una plantilla (`music.keep`); cada clip tiene la suya (un clip nuevo empieza sin música).
- Nunca se usa la sesión de TikTok del navegador ni se resuelven verificaciones: si TikTok pide algo, se enseña su ventana para que lo haga la persona.
- Registros: `cortex-app.log` (líneas «música …») y `grabador.log` (líneas «🎵 …»).
- Pruebas: `tests/pagina.test.js` (bloque «Música viral»), `tests/grabador.test.py` (punto 9) y, en la app, `test/musica-harness.js` y
  `test/app-musica-harness.js` (la app entera contra un TikTok de mentira).

## Cuentas y panel

- Cada clipper entra en la web con su contraseña (se la das tú desde `/panel`). Sin contraseña no se ve la web.
- Lo que abre y exporta cada uno se guarda en el servidor y se ve en `/panel` (vídeo, título, formato, de dónde salió).
- **Los datos se guardan en un volumen de Railway** (Settings → Volumes → montado en `/data`). Sin volumen se borran en cada actualización:
  si falta, el panel lo avisa arriba del todo en rojo (y también si faltan `GEMINI_KEY` o `ELEVENLABS_KEY`).
- `MAX_GB` (5 por defecto): espacio máximo para vídeos; al pasarse, se borran los más viejos (la ficha se queda).
