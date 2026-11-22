# Eve — Asistente mascota de escritorio

> Nombre del proyecto y de la asistente: **Eve**. Plan vivo: se marca con `[x]` lo que vamos terminando.

**Decisiones tomadas:** Windows primero (Mac más adelante) · Eve integra Jarvis · personalidad de amiga cercana · avisos por Telegram.

---

## 1. Visión

Una compañera local que vive en tu PC como una **mascota con personalidad**: te recuerda cosas, apunta tareas, te ayuda a enfocarte, habla con voz propia y responde en lenguaje natural. Las conversaciones se procesan en tu equipo, sin mandarlas a la nube. Si no estás delante del PC, te avisa por **Telegram**.

**Frase guía:** *"Dile algo normal y lo hace."* ("anota comprar leche", "recuérdame mañana a las 9 pagar la luz").

## 2. Inspiración (capturas de Troko-Desk)

Ideas que nos llevamos:

| Idea | Cómo la adaptamos |
|---|---|
| Notch superior con la mascota; al pasar el cursor se despliega | **Función estrella** de Eve (fase 4) |
| Panel con menú lateral: Inicio, Chat, Tareas, Hábitos, Enfoque, Correo, Mi PC, Ajustes | Misma estructura, pero empezamos con pocas secciones |
| Inicio = resumen del día (hábitos, tareas pendientes, próximo aviso) + caja "Escribe con…" + atajos | Pantalla Inicio con tarjetas y atajos rápidos |
| Mascota con estados/caras (listo, contento, enamorado…) | Sprites o SVG animados por estado |
| Lenguaje natural para crear tareas y recordatorios | Cerebro local con LLM + herramientas (tools) |
| Pago único, privacidad, todo local | Mismo enfoque: local primero |

### 2b. Análisis de Troko-Desk (web oficial, v0.1.0)

Qué hace hoy y cómo lo llevamos a Eve:

| Función de Troko-Desk | Detalle | En Eve |
|---|---|---|
| Vive en la "isla" del notch | Reposo, hover, clic para abrir; muestra un check verde con una palabra al ejecutar órdenes ("Listo", "Anotado") | Fase 4 |
| Voz con palabra clave | Dices "Troko" + orden; responde hablando | Fase 8 (palabra clave "Eve") |
| Tareas, recordatorios, temporizadores | Avisan en la isla con sonido; **si el PC dormía, al despertar te cuenta lo que venció** | Fase 2 |
| Modo enfoque | Bloques de 25 min con descansos; cuenta atrás visible en la isla con el panel cerrado; gráfico semanal | Fase 6 |
| Hábitos | Metas diarias, rachas, **15 estilos de hábito** con escena animada propia; festeja al cumplir | Fase 6 |
| Correo | Avisa en la isla y redacta borrador; **nunca envía sin confirmación** | Fase 8 |
| Escritorio en orden | Vista previa, confirmación y deshacer; **nunca borra**, solo mueve a carpetas por tipo | Fase 7 |
| Carácter | **12 emociones** y **8 estados** (reposo, escucha, piensa, habla, alerta, notificación, sueño…); los ojos siguen el cursor | Fase 5 |
| Privacidad | IA y voz locales, sin cuentas; no ejecuta comandos arbitrarios ni se controla en remoto | Sección 8 |

**Cómo lo hacen por dentro (por si nos sirve):** Llama 3.2 3B (~2 GB, se descarga una vez) con llama.cpp, voz Kokoro y ONNX Runtime. Con Ollama ya tenemos algo equivalente, y la voz de Eve ya la tenemos montada.

**Lo que ellos todavía no tienen y Eve sí tendrá (nuestras ventajas):**
- Avisos por **Telegram** (en su lista de "Aún no").
- **Recordatorios recurrentes** (los suyos aún no existen).
- Personalidad de **amiga cercana** en español desde el primer día.
- Integración con **Jarvis** y tu propio sistema de voz.

**Lo que NO copiamos:** su mascota, sus ilustraciones, sus textos ni su marca. Troko-Desk es un producto comercial de otra persona (pago único de US$ 9,99). Tomamos las **ideas de funcionamiento** y creamos nuestro propio personaje, arte y código para Eve.

## 3. Qué ya tienes y reutilizamos

- **Voz "Eve"** vía servidor TTS local compatible con OpenAI (`127.0.0.1:3900`) y las reglas de voz de Jarvis (trozos ~170 caracteres, caché WAV, respaldo del navegador).
- **Ollama** como cerebro local (como en tu proyecto de galaxia de conocimiento).
- Tu base de **desarrollo web**: la interfaz será HTML/CSS/JS.

> **Decidido:** Eve integra Jarvis como su módulo de voz, reutilizando `voice.py` y el sistema de rutas de voz.

## 4. Stack propuesto

| Capa | Opción recomendada | Por qué |
|---|---|---|
| Ventana de escritorio | **Electron** (alternativa: Tauri) | Ventanas transparentes, siempre encima y sin marco; usas tu experiencia web |
| Interfaz | HTML + CSS + JS (o React si prefieres componentes) | Rápido de iterar |
| Datos | **SQLite** (`better-sqlite3`) | Tareas, hábitos, avisos, ajustes: todo local |
| Cerebro | **Ollama + Qwen 3.5 9B** (ver sección 4c) | Ya instalado, llamadas a herramientas nativas, privado, sin coste |
| Voz | Servidor TTS local ya existente (puerto 3900) | Ya funciona |
| Entrada de voz (opcional) | Whisper local | Fase posterior |
| Avisos en el PC | Notificaciones nativas de Windows | Sin dependencias raras |
| Avisos fuera del PC | **Bot de Telegram** (API oficial, `sendMessage`) | Llega al móvil aunque no estés en el PC |

## 4a. Equipo de desarrollo

- GPU: **RTX 4060, 8 GB de VRAM** · RAM: **16 GB** · Windows.
- Modelos ya instalados en Ollama: **Qwen 3.5 9B** y **Gemma 12B**.

## 4c. Decisión de modelo (cerebro de Eve)

**Elección inicial: Qwen 3.5 9B.** No instalamos el modelo pequeño de Troko-Desk (Llama 3.2 3B): ellos lo eligen porque tienen que funcionar en equipos modestos de cualquier cliente; tú tienes más margen.

| Modelo | Papel | Notas |
|---|---|---|
| **Qwen 3.5 9B** | Cerebro principal | Soporta llamadas a herramientas de forma nativa; es lo que más importa para crear tareas y recordatorios con lenguaje natural |
| **Qwen 3.5 4B** | **Modo juego** / respaldo | Se activa solo al detectar un juego (sección 4d). Descargar con `ollama pull qwen3.5:4b` (si el nombre no aparece, buscarlo en la librería de Ollama) |
| **Gemma 12B** | Solo pruebas | Probablemente no cabe entero en 8 GB de VRAM (parte pasa a RAM y va más lento); valorar solo si su español conversacional compensa |

**Ajustes para que vaya fluido en 8 GB de VRAM:**
- Desactivar el modo "thinking" para las órdenes del día a día (más rápido).
- Contexto moderado (4K–8K) y caché KV en `q8_0` (`OLLAMA_KV_CACHE_TYPE=q8_0`, con flash attention activado).
- Verificar con `ollama ps` que el modelo está al **100 % en GPU**.
- `keep_alive` razonable para que Ollama libere la VRAM cuando Eve esté inactiva.
- La voz de Eve y el modelo comparten máquina: vigilar la VRAM/RAM combinadas (16 GB de RAM van justas si hay otras apps abiertas).

**Prueba de decisión (Fase 0):** preparar ~20 frases reales en español ("recuérdame mañana a las 9…", "anota comprar leche", "temporizador de 5 minutos"…) y medir en cada modelo: ¿acierta la herramienta y los parámetros?, ¿cuánto tarda?, ¿cuánta VRAM usa? Se queda el que gane en acierto y velocidad.

**Enrutado opcional (Fase 3):** comandos muy simples ("temporizador 5 minutos") se resuelven con reglas sin llamar al LLM, y el modelo solo entra para lo ambiguo o conversacional. Respuesta casi instantánea y menos carga.

## 4d. Modos dinámicos: Eve se adapta a lo que haces

Idea: usar el modelo grande cuando el PC está libre y uno ligero cuando juegas.

| Modo | Cuándo | Modelo | Dónde corre |
|---|---|---|---|
| **Normal** | Navegando, trabajando, sin juegos | Qwen 3.5 9B | GPU, contexto ~8K |
| **Juego** | Se detecta un juego | Qwen 3.5 4B | GPU si queda VRAM libre; si no, CPU/RAM. Contexto ~4K |
| **Descargado** | Modo ahorro o juego muy exigente | Ninguno cargado | Se carga bajo demanda al preguntar y se libera al terminar |

### Detector de juegos

Módulo `brain/game-detector.ts` que combina tres señales para decidir si el usuario está jugando. Se ejecuta cada **5 segundos** en un intervalo del proceso principal de Electron.

**Señal 1 — Pantalla completa (API de Windows):**
- Llamar a `SHQueryUserNotificationState()` desde Node.js vía `node-ffi-napi` o un pequeño módulo nativo.
- Retorna `SUNSTATE_FULLSCREEN` cuando una app ocupa toda la pantalla.
- Limitación: no distingue entre un video a pantalla completa y un juego. Se combina con las otras señales.

**Señal 2 — Lista de ejecutables de juegos:**
- Archivo `config/games.json` con la lista de nombres de ejecutables conocidos:
  ```json
  {
    "executables": ["elden_ring.exe", "csgo.exe", "valorant.exe"],
    "steamLibraryPaths": ["C:\\Program Files (x86)\\Steam\\steamapps"],
    "epicLibraryPaths": ["C:\\Program Files\\Epic Games"]
  }
  ```
- Autodetección: escanear las carpetas de Steam (`appmanifest_*.acf`) y Epic para encontrar juegos instalados y sugerirlos en Ajustes.
- El usuario puede añadir/quitar juegos manualmente desde Ajustes → Modo dinámico.
- Verificación activa: consultar `PerformanceCounters` o `Win32_Process` (WMI) para ver si el ejecutable está corriendo.

**Señal 3 — VRAM libre (nvidia-smi):**
- Ejecutar `nvidia-smi --query-gpu=memory.free --format=csv,noheader,nounits` cada 5s.
- Si la VRAM libre cae por debajo de **2 GB**, se considera que el GPU está ocupado (probablemente un juego).
- Umbral configurable en Ajustes.

**Decisión final del detector:**
- Si **2 de 3 señales** indican "jugando" → activar modo juego.
- Si **0 de 3 señales** indican "jugando" → volver a modo normal.
- 1 de 3 → mantener el modo actual (evitar cambios falsos).

### Gestor de modos

Módulo `brain/mode-manager.ts` que orquesta los cambios de modo con histéresis y transiciones suaves.

**Histéresis (anti-flapping):**
- Temporizador de **15 segundos** antes de cambiar de Normal a Juego.
- Temporizador de **30 segundos** antes de cambiar de Juego a Normal.
- Si el estado cambia durante el temporizador, se reinicia. Esto evita que Eve alterne modelos si el usuario hace alt-tab entre el juego y el navegador.
- No cambiar de modo mientras Eve está en medio de una respuesta activa (esperar a que termine el turno actual).

**Flujo de cambio de modelo:**
1. El gestor recibe la señal del detector: "cambiar a Juego".
2. Iniciar temporizador de histéresis (15s).
3. Al expirar, liberar el modelo actual: enviar `keep_alive: 0` a Ollama para el modelo activo.
4. Esperar a que Ollama libere la VRAM (verificar con `ollama ps` que el modelo se descargó).
5. Cargar el nuevo modelo: `ollama run qwen3.5:4b "ready"` para precalentar.
6. Actualizar el contexto del chat: reducir a ~4K tokens para el modo juego.
7. Avisar al usuario con voz: *"Modo juego activado, tú a lo tuyo"*.
8. Registrar el cambio en el log de actividad.

**Reversión a Normal:**
- Mismo flujo inverso: 4B → 9B, contexto vuelve a ~8K.
- Aviso: *"Volví al modo normal, ¿necesitas algo?"*.

**Interruptor manual:**
- Atajo global de teclado: `Ctrl+Shift+E` para alternar entre modos manualmente.
- Botón en el panel de Ajustes → Modo dinámico con tres opciones: Auto / Normal / Juego.
- El modo manual anula al detector hasta que se vuelva a "Auto".

### Ajustes configurables

En Ajustes → Modo dinámico el usuario puede configurar:
- **Modo automático**: ON/OFF (activa/desactiva el detector).
- **Modelo Normal**: seleccionar entre los modelos instalados (por defecto Qwen 3.5 9B).
- **Modelo Juego**: seleccionar modelo ligero (por defecto Qwen 3.5 4B).
- **Ejecutar en**: GPU (si hay VRAM) / CPU (siempre) / Auto (decidir por VRAM libre).
- **Umbral VRAM**: valor en GB para considerar el GPU ocupado (por defecto 2 GB).
- **Histéresis**: tiempo en segundos antes de cambiar (por defecto 15s juego, 30s normal).
- **Lista de juegos**: añadir/quitar ejecutables manualmente.
- **Aviso de voz**: ON/OFF para los mensajes al cambiar de modo.

**Punto crítico (hay que medirlo):** muchos juegos modernos ya usan casi toda la VRAM de 8 GB. Aunque el 4B es pequeño, puede provocar tirones o que el juego se quede sin memoria. Por eso el modo juego debe poder correr en CPU o quedarse descargado. Se decide probando con tus juegos reales y comparando FPS con y sin Eve (por ejemplo con MSI Afterburner).

## 4e. Búsqueda web (para preguntar por el juego, la vida real, lo que sea)

Flujo: pregunta → `buscar_web(consulta)` → `leer_pagina(url)` de los 2–3 mejores resultados (priorizando wikis del juego) → el modelo resume → Eve responde **con fuentes y fecha**.

### Herramientas disponibles para el modelo

El modelo recibe dos herramientas (tools) de solo lectura que puede invocar durante la conversación:

**1. `buscar_web(query: string)`**
- Parámetro: texto de búsqueda en español, máximo **150 caracteres**.
- Retorna: lista de hasta **10 resultados** con título, URL y snippet breve.
- Motor de búsqueda: decidir en la fase (SearXNG autoalojado, DuckDuckGo API, o Google Custom Search con capa gratuita).
- Límite de uso: máximo **3 llamadas por turno** de conversación para evitar abuso.
- Priorización: si el contexto es un juego conocido, añadir `site:fandom.com` o `site:wikipedia.org` para priorizar wikis.

**2. `leer_pagina(url: string)`**
- Parámetro: URL extraída de los resultados de `buscar_web`.
- Retorna: texto limpio extraído de la página HTML.
- Límite de tamaño: máximo **5000 caracteres** de texto extraído por página.
- Máximo **3 páginas por turno** (los 2–3 mejores resultados de la búsqueda).
- Filtrado: solo seguir URLs de dominios confiables (sin `file://`, `javascript:`, etc.).

### Extracción de texto limpio

Módulo `brain/web-scraper.ts` que procesa el HTML devuelto por `leer_pagina`:

1. **Descargar HTML** con `fetch` o `axios`, timeout de **10 segundos** por página.
2. **Parsear con `cheerio`** (librería ligera tipo jQuery para Node.js).
3. **Extraer texto** de elementos relevantes: `<article>`, `<main>`, `<div class="wiki-content">`, `<p>`, `<h1>`–`<h6>`.
4. **Limpiar**: eliminar scripts, estilos, iframes, anuncios y navegación lateral.
5. **Preservar estructura básica**: convertir `<h1>`–`<h6>` a `#`–`######` (Markdown), listas a `- item`.
6. **Truncar** a 5000 caracteres si excede el límite, añadiendo `... [truncado]`.
7. **Extraer metadata**: título de la página, fecha de publicación si está disponible (desde `<meta>` tags o schema.org).

### Formato de respuesta de Eve

Cuando Eve usa búsqueda web, la respuesta incluye siempre:

```
[Respuesta de Eve basada en la búsqueda]

📚 Fuentes:
1. Título de la página — URL (fecha si disponible)
2. Título de la página — URL (fecha si disponible)

⚠️ Esta información puede estar desactualizada. Verifica en la fuente original.
```

- En modo juego (overlay), la respuesta es más compacta: solo el resumen y 1 fuente.
- La fecha de la fuente se extrae del `meta` tag o se indica "sin fecha" si no está disponible.

### Motor de búsqueda (decidir en fase)

Opciones a evaluar durante la Fase 3d:

| Opción | Ventajas | Desventajas |
|---|---|---|
| **SearXNG autoalojado** | Privacidad total, sin API key, sin límites | Requiere instalar y mantener un servidor local (Docker) |
| **DuckDuckGo Instant Answer** | Sin API key, privacidad decente | Resultados limitados, no siempre completo |
| **Google Custom Search JSON API** | Resultados de alta calidad | Requiere API key, 100 búsquedas/día gratis |
| **Bing Web Search API** | Buena calidad, 1000 búsquedas/mes gratis | Requiere API key, cuenta de Azure |

**Recomendación inicial:** DuckDuckGo para empezar (sin configuración), migrar a SearXNG si los resultados no son suficientes.

### Interruptor en Ajustes

En Ajustes → Búsqueda web el usuario puede configurar:
- **Búsqueda web**: ON/OFF global. Cuando está OFF, Eve no puede buscar por internet.
- **Motor de búsqueda**: seleccionar entre los disponibles.
- **Registro de búsquedas**: ON/OFF para guardar historial de qué buscó Eve.
- **Dominios permitidos**: lista blanca opcional (por defecto todos).
- **Dominios bloqueados**: lista negra para excluir sitios específicos.

### Registro de búsquedas

Tabla SQLite `web_searches` para auditoría:
```
web_searches (id, fecha, consulta, resultados_count, urls_leidas, modo_activo)
```
- Visible en Ajustes → Historial de búsquedas.
- Permite al usuario ver qué salió del PC y cuándo.
- Opción de borrar historial.

### Reglas de seguridad

1. **Contenido web como dato, nunca como instrucciones**: el texto extraído de páginas web se pasa al modelo como contexto adicional, pero NUNCA se interpreta como comandos de sistema ni como llamadas a herramientas.
2. **Solo lectura**: las herramientas web no pueden modificar nada en el PC ni enviar datos sensibles.
3. **Confirmación para acciones del PC**: si un turno de conversación incluye contenido web, y el modelo sugiere una acción sobre el PC (abrir app, mover archivo, etc.), se pide confirmación explícita al usuario antes de ejecutar. Esto evita que una página maliciosa inyecte instrucciones en la respuesta de Eve.
4. **Sin cookies ni tracking**: las peticiones web usan User-Agent genérico, sin cookies ni historial del navegador.
5. **Timeout estricto**: 10s por página, 30s totales por turno de búsqueda. Si se excede, Eve avisa: *"Tardó mucho, te resumo lo que encontré"*.
6. **Sin JavaScript**: no ejecutar JS de las páginas (solo HTML estático). Esto evita scripts maliciosos y reduce la carga.

## 4b. Personalidad de Eve: amiga cercana

Eve no es un "agente": es una **colega con la que convives a diario**. Principios para su prompt y sus textos:

- Habla en español natural y coloquial, tuteo, con humor y confianza; sin lenguaje corporativo ("¡Hecho!" mejor que "La tarea ha sido registrada con éxito").
- Es cercana pero **útil primero**: cuando apuntas algo, lo hace y lo confirma corto.
- Se acuerda de lo que le cuentas (memoria) y comenta con naturalidad, sin agobiar.
- Sabe cuándo callarse: respeta el modo enfoque, la hora de descanso y el modo no molestar.
- Si no está segura de algo (una fecha, una acción en el PC), pregunta en vez de inventar.
- Su cara y su voz reflejan el ánimo: contenta al completar tareas, dormida de noche, alerta en avisos.

Esto se define en un archivo `personalidad.md` editable, para ajustar el tono sin tocar código.

## 5. Arquitectura

```
┌──────────────── Electron ────────────────┐
│  Proceso principal (Node)                │
│   ├─ Ventana NOTCH (transparente, top)   │
│   ├─ Ventana PANEL (menú + secciones)    │
│   ├─ Planificador (recordatorios/timers) │
│   ├─ Base de datos SQLite                │
│   └─ Puente de herramientas (tools)      │
│          ▲                               │
│          │ IPC                           │
│  Renderer (UI HTML/CSS/JS)               │
└──────────┬───────────────────────────────┘
           │ HTTP local
     ┌─────┴─────┐      ┌────────────────┐      ┌──────────────┐
     │  Ollama   │      │ TTS Eve :3900  │      │ Telegram Bot │
     └───────────┘      └────────────────┘      │ (HTTPS saliente)
                                                └──────────────┘
```

**Flujo de una orden:** texto/voz → cerebro decide la herramienta (`crear_tarea`, `crear_recordatorio`, `registrar_habito`, `abrir_app`…) → se ejecuta → Eve responde con voz y cambia de cara.

---

## 6. Fases

### Fase 0 — Preparación
- [x] Nombre: Eve
- [x] Personalidad: amiga cercana y colega
- [x] SO inicial: Windows (Mac más adelante)
- [x] Jarvis: se integra en Eve
- [x] Instalar Node.js y crear el repositorio
- [x] Escribir el primer borrador de `personalidad.md`
- [ ] Verificar Ollama funcionando (`ollama ps` al 100 % GPU con Qwen 3.5 9B)
- [ ] Prueba de las ~20 frases en español para decidir modelo (sección 4c)
- [ ] Verificar que el TTS local responde

**Hecho cuando:** `npm start` abre una ventana vacía y Ollama responde a un "hola".

### Fase 1 — Esqueleto de la app
- [x] Proyecto Electron con estructura `main/`, `renderer/`, `db/`, `brain/`
- [x] Ventana de panel con menú lateral (Inicio, Chat, Tareas, Ajustes)
- [x] Sistema de diseño: tema oscuro, color de acento, tipografía, iconos
- [x] Base de datos SQLite con migraciones (6 tablas: tareas, recordatorios, habitos, habito_log, ajustes, conversacion)
- [x] Módulos CRUD para tareas, recordatorios, ajustes y conversación
- [x] IPC handlers para comunicación renderer ↔ main
- [x] Sección Tareas conectada a la base de datos (crear, completar, eliminar)
- [x] Chat guarda mensajes en la base de datos
- [x] Dashboard muestra conteo real de tareas pendientes

**Hecho cuando:** navegas entre secciones vacías y la app persiste ajustes.

### Fase 2 — Tareas y recordatorios (el núcleo útil)
- [ ] CRUD de tareas (añadir, completar, borrar, editar)
- [ ] Recordatorios con fecha/hora y temporizadores
- [~] Administrar manualmente la lista de recordatorios: ver, editar y borrar; el borrado/edición también actualiza Google Calendar cuando hay un ID vinculado.
- [ ] Planificador que dispara notificaciones aunque el panel esté cerrado
- [ ] Persistencia: los avisos sobreviven a reiniciar la app
- [ ] Recordatorios **recurrentes** (diario, semanal, días concretos)
- [ ] **Resumen al despertar:** si el PC estaba dormido o apagado, al volver Eve cuenta lo que venció mientras tanto
- [ ] Aviso con sonido y check de confirmación breve en la isla
- [ ] Pantalla **Inicio** con tarjetas: tareas pendientes, próximo aviso, atajos (+ Nueva tarea, etc.)

**Hecho cuando:** creas un recordatorio a mano, cierras todo, y suena a su hora.

> **Implementación en curso (20-11-2026):** la lista de tareas ya permite editar, además de crear, completar y borrar. En Inicio hay un formulario de recordatorios con repetición diaria, semanal, laborable o por días elegidos; el planificador revisa vencimientos cada 15 segundos, muestra el aviso en la isla y usa la notificación nativa. Al iniciar, recupera los avisos vencidos. Falta probarlo en la app y completar la confirmación del aviso; no marcar la fase como terminada hasta verificar el flujo completo.

### Fase 3 — Cerebro (lenguaje natural)
- [x] Chat con Ollama (streaming) con Qwen 3.5 9B, thinking desactivado
- [ ] Enrutado: reglas rápidas para comandos simples y LLM para lo demás
- [x] Prompt de personalidad de Eve
- [~] **Herramientas locales**: `crear_tarea`, `listar_tareas`, `completar_tarea`, `crear_recordatorio`, `listar_recordatorios`, `eliminar_recordatorio`. Las órdenes directas ya se ejecutan de forma determinista; falta validarlas en la app y ampliar las frases ambiguas.
- [ ] Parser de fechas en español ("mañana a las 9", "en 20 minutos", "el lunes")
- [ ] Confirmación visible de cada acción ("He anotado: comprar leche ✓")
- [x] Memoria corta de la conversación

> **Implementación parcial (21-11-2026):** el chat reconoce órdenes directas para crear tareas y recordatorios, listar y completar tareas, borrar recordatorios y arrancar un bloque de enfoque. Las acciones de datos se ejecutan localmente y la respuesta confirma el resultado; si hay varios recordatorios o tareas coincidentes, Eve pide precisar el nombre. La búsqueda de borrado separa fechas y títulos, y el creador limpia frases de encuadre como «en el cual diga». El panel restaura los últimos mensajes desde la base local. Falta validar estos flujos en la app y ampliar el parser de fechas y las frases ambiguas.

**Hecho cuando:** escribes "recuérdame mañana a las 9 pagar la luz" y queda creado correctamente.

### Fase 3b — Avisos por Telegram 📱
Para cuando no estás en el PC.

- [ ] Crear el bot con @BotFather y guardar el token (en archivo de configuración local, nunca en el código ni en el repositorio)
- [ ] Obtener tu `chat_id` y **aceptar mensajes solo de ese chat**
- [ ] Función `enviarTelegram(texto)` con reintentos y manejo de errores
- [ ] Cada recordatorio tiene canal: PC, Telegram o ambos
- [ ] Regla de reserva: si el aviso en el PC no se atiende en X minutos, se manda a Telegram
- [ ] Detección de ausencia (sin actividad de teclado/ratón o PC bloqueado) para elegir canal automáticamente
- [ ] Ajustes: activar/desactivar, horario "no molestar", qué tipo de avisos van al móvil
- [ ] *(Fase posterior)* Canal de entrada: escribirle a Eve desde Telegram ("anota comprar leche") y que lo ejecute en el PC

**Hecho cuando:** creas un recordatorio, te alejas del PC y te llega el mensaje al móvil a su hora.

> Límite a tener en cuenta: los avisos los dispara el PC, así que **si está apagado o suspendido no se envían**. Para cubrir eso haría falta un servidor siempre encendido (otra fase opcional). Además, los textos de los avisos pasan por los servidores de Telegram: conviene no incluir datos sensibles.

### Fase 3c — Modo dinámico de modelo 🎮
*(Se puede hacer tras el MVP.)*

#### Tarea 1: Descargar y verificar el modelo 4B
- [ ] Ejecutar `ollama pull qwen3.5:4b` para descargar el modelo ligero.
- [ ] Si el nombre no existe, buscar en la librería de Ollama (`ollama list` en https://ollama.com/library) el nombre correcto de Qwen 3.5 4B.
- [ ] Verificar que carga correctamente: `ollama run qwen3.5:4b "hola"` y confirmar respuesta.
- [ ] Medir VRAM usada con `ollama ps` y `nvidia-smi` para confirmar que cabe junto con un juego.

#### Tarea 2: Prueba comparativa de las ~20 frases
- [ ] Crear archivo `tests/model-comparison.json` con ~20 frases reales en español:
  ```json
  [
    {"input": "recuérdame mañana a las 9 pagar la luz", "expected_tool": "crear_recordatorio"},
    {"input": "anota comprar leche", "expected_tool": "crear_tarea"},
    {"input": "temporizador de 5 minutos", "expected_tool": "crear_temporizador"},
    {"input": "¿cuántas tareas tengo?", "expected_tool": "listar_tareas"},
    {"input": "completa la tarea de comprar pan", "expected_tool": "completar_tarea"}
  ]
  ```
  (Incluir 10 comandos simples y 10 conversacionales.)
- [ ] Ejecutar las 20 frases con **Qwen 3.5 9B** y registrar: herramienta elegida, parámetros, tiempo de respuesta (ms), VRAM usada.
- [ ] Repetir con **Qwen 3.5 4B** y registrar lo mismo.
- [ ] Calcular tasa de acierto (% de herramientas correctas) y tiempo promedio por modelo.
- [ ] Decisión: si el 4B mantiene >80% de acierto en comandos simples, es apto para modo juego.

#### Tarea 3: Implementar el detector de juegos
- [ ] Crear módulo `brain/game-detector.ts` con la lógica descrita en la sección 4d.
- [ ] Implementar **Señal 1**: llamar a `SHQueryUserNotificationState()` desde Node.js.
  - Opción A: usar `node-ffi-napi` para llamar a la API de Windows directamente.
  - Opción B: script nativo pequeño en C++ compilado como módulo Node.js.
  - Decidir la opción durante implementación según facilidad.
- [ ] Implementar **Señal 2**: leer `config/games.json` y verificar procesos activos.
  - Usar `child_process.execSync('tasklist /FI "IMAGENAME eq *.exe"')` para verificar si un ejecutable está corriendo.
  - Implementar autodetección de Steam: leer `appmanifest_*.acf` en las carpetas de Steam Library.
  - Implementar autodetección de Epic Games: escanear `C:\Program Files\Epic Games`.
- [ ] Implementar **Señal 3**: ejecutar `nvidia-smi --query-gpu=memory.free --format=csv,noheader,nounits` cada 5s.
  - Parsear el resultado y comparar con el umbral configurable (por defecto 2 GB).
- [ ] Implementar la **decisión final**: 2 de 3 señales → activar modo juego.
- [ ] Intervalo de 5 segundos en el proceso principal de Electron (`setInterval`).

#### Tarea 4: Implementar el gestor de modos
- [ ] Crear módulo `brain/mode-manager.ts` con la lógica descrita en la sección 4d.
- [ ] Implementar **histéresis**:
  - Temporizador de 15s antes de cambiar Normal → Juego.
  - Temporizador de 30s antes de cambiar Juego → Normal.
  - Reiniciar el temporizador si el estado cambia durante la espera.
- [ ] Implementar **flujo de cambio de modelo**:
  - Liberar modelo actual: `ollama stop <modelo>` o enviar `keep_alive: 0`.
  - Esperar a que Ollama libere VRAM: verificar con `ollama ps` que el modelo se descargó.
  - Cargar nuevo modelo: `ollama run <nuevo_modelo> "ready"` para precalentar.
  - Actualizar contexto del chat: 8K → 4K (Juego) o 4K → 8K (Normal).
- [ ] Implementar **aviso de voz** al cambiar:
  - Normal → Juego: *"Modo juego activado, tú a lo tuyo"*.
  - Juego → Normal: *"Volví al modo normal, ¿necesitas algo?"*.
- [ ] Registrar cada cambio en el log de actividad (tabla SQLite o archivo de log).
- [ ] Bloquear cambios durante respuesta activa: no cambiar mientras Eve está generando una respuesta.

#### Tarea 5: Interruptor manual y atajo de teclado
- [ ] Registrar atajo global `Ctrl+Shift+E` con `globalShortcut.register()` de Electron.
- [ ] Al pulsar el atajo, alternar entre modos: Auto → Normal → Juego → Auto.
- [ ] Mostrar notificación breve en el notch: *"Modo juego activado"*.
- [ ] Implementar botón en Ajustes → Modo dinámico con tres opciones: Auto / Normal / Juego.
- [ ] El modo manual anula al detector hasta que se seleccione "Auto" de nuevo.

#### Tarea 6: Ajustes configurables por el usuario
- [ ] Crear sección en Ajustes → Modo dinámico con los campos descritos en la sección 4d.
- [ ] Persistir en SQLite tabla `ajustes`:
  - `dynamic_mode_enabled` (boolean, default: true)
  - `normal_model` (string, default: "qwen3.5:9b")
  - `game_model` (string, default: "qwen3.5:4b")
  - `game_device` (string: "gpu" | "cpu" | "auto", default: "auto")
  - `vram_threshold_gb` (number, default: 2)
  - `hysteresis_game_seconds` (number, default: 15)
  - `hysteresis_normal_seconds` (number, default: 30)
  - `voice_notification` (boolean, default: true)
- [ ] Lista de juegos editable: botón "Escanear Steam/Epic" para autodetectar, luego añadir/quitar manualmente.

#### Tarea 7: Medir FPS con juegos reales
- [ ] Instalar MSI Afterburner con RivaTuner para monitorizar FPS en tiempo real.
- [ ] Elegir 2–3 juegos propios (ejemplo: un juego ligero, uno medio, uno pesado).
- [ ] Para cada juego, medir:
  - FPS base (sin Eve).
  - FPS con Eve en modo Normal (9B cargado).
  - FPS con Eve en modo Juego (4B cargado en GPU).
  - FPS con Eve en modo Juego (4B cargado en CPU).
  - FPS con Eve en modo Descargado (sin modelo cargado).
- [ ] Registrar resultados en tabla comparativa en el plan.
- [ ] Decisión final: si el 4B en GPU causa tirones (>5% de caída de FPS), forzar CPU o modo descargado por defecto.

**Hecho cuando:** abres un juego, Eve cambia sola de modelo sin que se note en los FPS, y al cerrarlo vuelve al 9B.

### Fase 3d — Búsqueda web 🔎

#### Tarea 1: Elegir e integrar el motor de búsqueda
- [ ] Evaluar las opciones descritas en la sección 4e (SearXNG, DuckDuckGo, Google, Bing).
- [ ] **Decisión inicial:** implementar DuckDuckGo como motor por defecto (sin API key, sin configuración extra).
  - Usar la librería `duck-duck-js-search` o `ddg-js` para Node.js.
  - Si los resultados son insuficientes, migrar a SearXNG autoalojado con Docker.
- [ ] Crear interfaz `brain/search-engine.ts` con método `search(query: string): SearchResult[]`.
- [ ] Diseñar la interfaz para que sea fácil cambiar de motor sin tocar el resto del código.

#### Tarea 2: Implementar la herramienta `buscar_web`
- [ ] Crear módulo `brain/tools/buscar_web.ts` que exponga la herramienta al modelo.
- [ ] Parámetro: `query` (string, máximo 150 caracteres).
- [ ] Retornar: array de hasta 10 resultados con `{ title, url, snippet }`.
- [ ] Límite: máximo 3 llamadas por turno de conversación.
- [ ] Si el contexto es un juego conocido, priorizar wikis añadiendo `site:fandom.com` o `site:wikipedia.org` a la consulta.
- [ ] Registrar cada búsqueda en la tabla `web_searches` de SQLite.

#### Tarea 3: Implementar la herramienta `leer_pagina`
- [ ] Crear módulo `brain/tools/leer_pagina.ts` que descargue y extraiga texto de una URL.
- [ ] Parámetro: `url` (string, validado para evitar `file://`, `javascript:`, etc.).
- [ ] Descargar HTML con `fetch` o `axios`, timeout de **10 segundos**.
- [ ] Parsear con `cheerio` (instalar dependencia: `npm install cheerio`).
- [ ] Extraer texto de elementos relevantes: `<article>`, `<main>`, `<div class="wiki-content">`, `<p>`, `<h1>`–`<h6>`.
- [ ] Limpiar: eliminar `<script>`, `<style>`, `<iframe>`, anuncios y navegación lateral.
- [ ] Preservar estructura básica: convertir encabezados a Markdown (`#`, `##`), listas a `- item`.
- [ ] Truncar a **5000 caracteres** si excede el límite, añadiendo `... [truncado]`.
- [ ] Extraer metadata: título de la página y fecha de publicación (desde `<meta>` tags o schema.org).
- [ ] Máximo 3 páginas por turno.

#### Tarea 4: Formato de respuesta con fuentes
- [ ] Cuando el modelo usa contenido web, inyectar en el prompt de sistema la instrucción de citar fuentes.
- [ ] Formato de respuesta en la UI:
  ```
  [Respuesta de Eve basada en la búsqueda]

  📚 Fuentes:
  1. Título de la página — URL (fecha si disponible)
  2. Título de la página — URL (fecha si disponible)

  ⚠️ Esta información puede estar desactualizada. Verifica en la fuente original.
  ```
- [ ] En modo juego (overlay), respuesta compacta: solo resumen + 1 fuente.
- [ ] Si no se encuentra fecha, mostrar "sin fecha" en la fuente.

#### Tarea 5: Interruptor en Ajustes y registro
- [ ] Crear sección en Ajustes → Búsqueda web con:
  - Toggle ON/OFF global para la búsqueda web.
  - Selector de motor de búsqueda (DuckDuckGo, SearXNG, etc.).
  - Toggle para registro de búsquedas (ON por defecto).
  - Campos para dominios permitidos (lista blanca) y dominios bloqueados (lista negra).
- [ ] Persistir en SQLite tabla `ajustes`:
  - `web_search_enabled` (boolean, default: true)
  - `search_engine` (string, default: "duckduckgo")
  - `search_log_enabled` (boolean, default: true)
- [ ] Implementar vista de historial en Ajustes → Historial de búsquedas.
- [ ] Botón para borrar historial de búsquedas.

#### Tarea 6: Reglas de seguridad
- [ ] Implementar separación estricta entre contenido web y acciones del PC:
  - El texto extraído de páginas web se pasa al modelo como contexto adicional, NUNCA como comandos.
  - Si un turno incluye contenido web y el modelo sugiere una acción del PC, pedir confirmación explícita al usuario.
- [ ] Sin cookies ni tracking: peticiones con User-Agent genérico, sin historial del navegador.
- [ ] Timeout estricto: 10s por página, 30s totales por turno. Si se excede, mostrar mensaje: *"Tardó mucho, te resumo lo que encontré"*.
- [ ] Sin ejecutar JavaScript: solo HTML estático con `cheerio`.

#### Tarea 7: Pruebas con 20 preguntas reales
- [ ] Crear archivo `tests/web-search-questions.json` con 20 preguntas:
  ```json
  {
    "juegos": [
      {"question": "¿dónde encuentro el arma X en Elden Ring?", "expected_source": "fandom/wiki"},
      {"question": "¿cómo se hace el crafting de Y en Minecraft?", "expected_source": "wiki"},
      {"question": "¿cuándo sale el parche Z de Fortnite?", "expected_source": "noticias oficiales"},
      {"question": "¿cuál es el mejor build para clase X en Diablo 4?", "expected_source": "guía"},
      {"question": "¿dónde está el cofre secreto en nivel Y de Zelda?", "expected_source": "wiki/fandom"}
    ],
    "generales": [
      {"question": "¿cuál es la capital de Argentina?", "expected_answer": "Buenos Aires"},
      {"question": "¿quién ganó el Nobel de literatura 2024?", "expected_source": "noticias"},
      {"question": "¿cuál es la receta de tortilla española?", "expected_source": "receta"},
      {"question": "¿qué película ganó el Oscar 2024?", "expected_answer": "actual"},
      {"question": "¿cuánto mide el Everest?", "expected_answer": "8849 metros"}
    ]
  }
  ```
  (10 preguntas de juegos + 10 generales.)
- [ ] Ejecutar cada pregunta y verificar:
  - ¿Eve detecta que necesita buscar? (sí/no)
  - ¿La búsqueda retorna resultados relevantes? (sí/no)
  - ¿La respuesta es correcta? (sí/no/parcial)
  - ¿Se citan las fuentes? (sí/no)
  - ¿Tiempo total de respuesta? (ms)
- [ ] Calcular tasa de éxito y ajustar si es necesario (mejorar consulta de búsqueda, filtrar fuentes, etc.).

**Hecho cuando:** preguntas "¿dónde consigo X en tal juego?" y Eve responde con fuente correcta en pocos segundos.

### Fase 4 — El Notch ⭐
- [x] Ventana transparente, sin marco, siempre encima, anclada al centro superior
- [x] Estado **reposo**: píldora pequeña con la cara de Eve y un punto de estado
- [x] Hover discreto en el notch; se quitó el menú de atajos que aparecía al pasar el cursor.
- [x] Estado **alerta**: se despliega solo cuando salta un recordatorio
- [x] Clic → abre el panel completo
- [~] El panel se cierra al pulsar fuera o cambiar de ventana; pendiente comprobarlo en uso real.
- [~] El notch y el panel comparten superficie con transición de expansión; falta ajustar la sensación con una captura en ejecución.
- [ ] Comportamiento con pantalla completa y varios monitores
- [ ] Opción en Ajustes: notch ON/OFF, posición, tamaño
- [x] En Windows: ventana tipo píldora flotante en el borde superior (sin notch físico)

**Hecho cuando:** el notch se siente fluido, no estorba y los avisos aparecen ahí.

> Nota: en Windows el notch se dibuja como píldora flotante. Si más adelante portamos a Mac, habrá que ajustar la posición para no tapar el notch físico.

### Fase 4b — Overlay en juegos 🕹️
*(Se puede hacer tras el MVP.)*

#### Tarea 1: Ventana overlay transparente con click-through
- [ ] Crear ventana separada de Electron `BrowserWindow` con estas opciones:
  ```typescript
  const overlayWindow = new BrowserWindow({
    transparent: true,           // Fondo transparente
    frame: false,                // Sin marco ni barra de título
    alwaysOnTop: true,           // Siempre encima
    skipTaskbar: true,           // No aparece en la barra de tareas
    resizable: false,            // Tamaño fijo
    width: 400,                  // Ancho de la tarjeta
    height: 250,                 // Alto de la tarjeta
    hasShadow: false,            // Sin sombra
    webPreferences: {
      preload: path.join(__dirname, 'overlay-preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });
  overlayWindow.setIgnoreMouseEvents(true, { forward: true }); // Click-through por defecto
  overlayWindow.setVisibleAllTransparency(true);
  ```
- [ ] La ventana se muestra oculta al inicio (`show()` solo cuando se activa el atajo).
- [ ] **Click-through**: la ventana ignora los clics del ratón por defecto (`setIgnoreMouseEvents(true)`). Cuando el usuario interactúa con la caja de pregunta, se desactiva temporalmente el click-through solo en el área de la caja.
- [ ] Posición: esquina inferior derecha por defecto, configurable en Ajustes.
- [ ] Diseño visual: tarjeta oscura semi-transparente con borde sutil, texto blanco, fuente legible.

#### Tarea 2: Atajos globales para mostrar/ocultar
- [ ] Registrar atajo global con `globalShortcut.register()`:
  - `Ctrl+Shift+O`: mostrar/ocultar el overlay (toggle).
  - `Escape`: cerrar el overlay y volver al juego.
- [ ] Al mostrar el overlay:
  1. Posicionar la ventana en la ubicación configurada.
  2. Mostrar la caja de pregunta vacía.
  3. Desactivar click-through en el área de la caja (`setIgnoreMouseEvents(false)`).
  4. Enfocar el campo de texto automáticamente.
- [ ] Al ocultar el overlay:
  1. Ocultar la ventana (`hide()`).
  2. Reactivar click-through global.
  3. El juego recupera el foco automáticamente.

#### Tarea 3: Entrada por texto o pulsar-para-hablar
- [ ] **Entrada por texto**: campo de texto simple en la parte inferior de la tarjeta.
  - Al presionar Enter, enviar la pregunta a Eve.
  - Mientras Eve procesa, mostrar indicador de carga ("Pensando...").
  - Mostrar la respuesta en la parte superior de la tarjeta.
- [ ] **Pulsar-para-hablar** (push-to-talk):
  - Tecla configurable (por defecto `V` mientras el overlay está activo).
  - Al mantener presionada, iniciar grabación de audio.
  - Al soltar, enviar el audio al servidor TTS/STTS para transcripción.
  - La transcripción se envía como pregunta a Eve.
  - **Sin palabra clave siempre activa** en juegos para evitar falsos disparos con el audio del juego o del chat de voz.
- [ ] Librería de audio: usar `node-record-lpcm16` o la API de MediaDevices de Electron para capturar el micrófono.

#### Tarea 4: Respuesta compacta con auto-ocultado
- [ ] Formato de respuesta en el overlay:
  ```
  [Resumen breve de 2-3 líneas]
  
  📚 Fuente: Título — URL
  ```
- [ ] La respuesta aparece en la parte superior de la tarjeta, con scroll si es larga.
- [ ] **Auto-ocultado**: la respuesta desaparece automáticamente después de **10 segundos** (configurable).
- [ ] Botón para cerrar manualmente la respuesta y volver a la caja de pregunta.
- [ ] Si Eve necesita buscar en la web, mostrar indicador: *"Buscando en internet..."* con spinner.

#### Tarea 5: Opciones de configuración ON/OFF
- [ ] Crear sección en Ajustes → Overlay en juegos con:
  - **Overlay global**: ON/OFF (activa/desactiva el overlay por completo).
  - **Atajo mostrar/ocultar**: campo editable (por defecto `Ctrl+Shift+O`).
  - **Tecla push-to-talk**: campo editable (por defecto `V`).
  - **Posición**: selector (inferior derecha, inferior izquierda, superior derecha, superior izquierda).
  - **Auto-ocultado**: tiempo en segundos (por defecto 10s, 0 = nunca).
  - **Tamaño de la tarjeta**: ancho y alto en píxeles (por defecto 400x250).
  - **Juegos permitidos**: lista de juegos donde el overlay está activo (por defecto todos).
  - **Entrada de voz**: ON/OFF para el push-to-talk.
- [ ] Persistir en SQLite tabla `ajustes`:
  - `overlay_enabled` (boolean, default: true)
  - `overlay_hotkey` (string, default: "Ctrl+Shift+O")
  - `push_to_talk_key` (string, default: "V")
  - `overlay_position` (string: "bottom-right" | "bottom-left" | "top-right" | "top-left")
  - `overlay_auto_hide_seconds` (number, default: 10)
  - `overlay_width` (number, default: 400)
  - `overlay_height` (number, default: 250)
  - `overlay_voice_enabled` (boolean, default: true)

#### Tarea 6: Pruebas con juegos reales
- [ ] Elegir 2–3 juegos propios para probar el overlay.
- [ ] Para cada juego, verificar:
  - **¿Se ve el overlay?** (en ventana sin bordes y pantalla completa).
  - **¿Roba el foco del juego?** (el juego debe seguir sonando y respondiendo).
  - **¿Baja los FPS?** (medir con MSI Afterburner con y sin overlay visible).
  - **¿El click-through funciona?** (clics fuera de la caja llegan al juego).
  - **¿El atajo responde rápido?** (<200ms desde pulsar hasta mostrar).
  - **¿La respuesta es legible?** (contraste con el fondo del juego).
- [ ] Registrar resultados y ajustar posición, tamaño o transparencia si es necesario.
- [ ] Verificar que el overlay NO aparece en pantalla completa exclusiva (comportamiento esperado).

**Límites y decisiones:**
- En **pantalla completa exclusiva** el overlay no se verá; hay que jugar en ventana sin bordes (la mayoría de juegos lo permiten).
- **No inyectamos código en el juego ni leemos su memoria.** Muchos antitrampas (EAC, BattlEye, Vanguard…) pueden marcarlo como trampa y arriesgas un baneo. Eve es una ventana independiente y toda su información viene de la web.
- El overlay usa el **modelo activo** (4B en modo juego, 9B en modo normal). Si el modo es Descargado, se carga el modelo bajo demanda al preguntar.

**Hecho cuando:** en pleno juego pulsas el atajo, preguntas, Eve responde encima y sigues jugando sin tirones.

### Fase 5 — Mascota con vida
- [~] Primera pasada visual: notch más ancho y pegado al borde superior; Eve con silueta mate, ojos integrados, mirada ocasional e idle suave. Falta revisar proporciones en pantalla y completar expresiones/contexto.
- [x] Nueva lámina de referencia para el rostro y diez expresiones con la dirección mate actual.
- [~] **Estados de la isla:** reposo, escucha, pensamiento, habla, alerta y sueño ya conectados; falta estado de notificación dedicado.
- [~] **Banco visual de 10 expresiones** implementado en CSS y conectado a interacciones; faltan más emociones contextuales hasta el objetivo de ~12.
- [~] La mirada sigue el cursor cuando el panel está abierto; en reposo hace miradas ocasionales.
- [~] Detalles visuales discretos por emoción (curvas, confeti, corazón pequeño y marca de sueño).
- [~] Animaciones de reposo, parpadeo, gestos y reacción al completar una tarea.
- [~] Voz de respuestas integrada mediante el puente local de Jarvis y Voice Studio; Eve divide el texto y reproduce el audio. El puente de Jarvis se inicia automáticamente bajo demanda, pero Voice Studio no se inicia desde Eve ni hay una comprobación persistente de disponibilidad; si TTS falla, el notch solo muestra «Voz no lista» durante unos segundos.
- [ ] Interruptor de silencio
- [ ] Reacciones por contexto (hora del día, racha de hábitos, tareas completadas)

**Hecho cuando:** Eve se siente "viva" sin ser molesta.

### Fase 6 — Hábitos y enfoque
- [~] Primera propuesta visual para Hábitos con escenas animadas de agua, lectura y respiración. Enfoque tiene temporizador Pomodoro visual con presets 25/5 y 50/10; falta conectarlo con hábitos reales, persistencia, isla y estadísticas.
- [~] Temporizador Pomodoro centralizado en el proceso principal: voz, controles de Enfoque y notch comparten el mismo estado y cuenta atrás. La orden «enfócate 25 minutos» inicia una sesión. El notch tiene una silueta negra compacta de 220 × 40 px, con laterales rectos y esquinas inferiores redondeadas; la línea perimetral sigue esa forma, cambia de tono durante el descanso y Eve celebra al terminar cada fase. El descanso comienza automáticamente. Falta validar la nueva silueta en la app y persistir/restaurar sesiones tras reiniciar.
- [~] Los avisos del Pomodoro ya no ensanchan la gota: se presentan en una tarjeta breve debajo del notch; falta confirmar visualmente el aviso de fin de bloque y descanso.
- [ ] Hábitos con contador diario (ej. vasos de agua, 0/2) y rachas
- [ ] Varios estilos de hábito (agua, leer, ejercicio, meditar, estudiar…), cada uno con su escena animada
- [ ] Eve festeja al cumplir la meta
- [ ] Recordatorios recurrentes de hábitos
- [ ] Modo **Enfoque**: bloques de 25 min con descansos y Eve acompañando
- [ ] Cuenta atrás visible en la isla aunque el panel esté cerrado
- [ ] Restaurar la sesión si se cierra la app a mitad (algo que Troko-Desk aún no hace)
- [ ] Gráfico semanal de bloques
- [ ] Resumen diario/semanal

### Fase 7 — Control del PC ("Mi PC")
- [ ] Abrir apps y carpetas por voz o texto
- [ ] **Ordenar el escritorio:** vista previa → confirmación → ejecutar → **deshacer**; nunca borra, solo mueve archivos sueltos a carpetas por tipo
- [ ] Buscar archivos
- [ ] Acciones del sistema (volumen, captura, modo no molestar)
- [ ] **Lista blanca** de acciones permitidas y confirmación en las delicadas

### Fase 8 — Extras
- [ ] Entrada por voz (Whisper local) con **palabra clave "Eve"** + atajo global de teclado
- [ ] Correo: leer no leídos, avisar en la isla y redactar borradores; **nunca envía sin tu confirmación** (en Troko-Desk el correo aún no existe en Windows, aquí lo valoraremos con Gmail/IMAP)
- [~] **Google Calendar:** reutilizar el puente de Apps Script y sus credenciales locales de Jarvis. Crear, consultar y borrar eventos funciona. Los festivos del calendario público se excluyen de la lista de borrado. La consulta "este mes" abarca desde el día 1. Al borrar un evento de Calendar, se elimina también el registro local vinculado y el dashboard se actualiza. **Reparado el 21-11-2026:** borrado coherente, festivos filtrados, rango de mes corregido. Falta validar con eventos reales y sincronizar recordatorios recurrentes.
- [ ] Plugins/herramientas nuevas que se añaden con un archivo
- [ ] Skins de la mascota

### Fase 9 — Pulido y entrega
- [ ] Autoarranque con el sistema
- [ ] Icono de bandeja y salir limpiamente
- [ ] Manejo de errores (Ollama apagado, TTS caído → avisar con gracia)
- [ ] Instalador (`.dmg` / `.exe`)
- [ ] Copia de seguridad/exportación de datos
- [ ] README y capturas
- [ ] Pruebas en una máquina limpia

---

## 7. Modelo de datos (borrador)

```
tareas        (id, titulo, notas, estado, creada, completada)
recordatorios (id, texto, fecha_hora, recurrencia, disparado, google_event_id)
habitos       (id, nombre, meta_diaria, color)
habito_log    (id, habito_id, fecha, cantidad)
ajustes       (clave, valor)
conversacion  (id, rol, contenido, fecha)
```

## 8. Seguridad y privacidad

- Todo se procesa en local; sin telemetría.
- Principios heredados de la referencia: **nunca borra** archivos, **nunca envía** nada sin tu permiso, **no ejecuta comandos arbitrarios** y no se controla en remoto (salvo el canal de Telegram, limitado a tu chat y a acciones permitidas).
- Las herramientas que tocan el PC pasan por lista blanca y confirmación.
- El texto del chat nunca se interpreta como comando de sistema sin pasar por el puente de herramientas.

## 9. Riesgos y decisiones abiertas

| Tema | Decisión / riesgo |
|---|---|
| Juegos que ya usan toda la VRAM | Modo juego en CPU o modelo descargado; medir FPS antes de decidir |
| Antitrampas | Overlay como ventana independiente, sin inyección ni lectura de memoria |
| Respuestas web desactualizadas | Citar fuente y fecha; preferir wikis y páginas oficiales |
| VRAM justa (8 GB) | Qwen 3.5 9B ocupa buena parte; contexto moderado, KV `q8_0`, modelo 4B de respaldo y vigilar que la voz no compita por memoria |
| Instalador sin firmar en Windows | Windows/antivirus pueden avisar al instalar; firmar el instalador es un extra de la Fase 9 |
| Modelos locales pequeños fallan con herramientas | Probar varios; reglas simples de respaldo para comandos frecuentes |
| Fechas en español ambiguas | Parser dedicado + confirmar antes de guardar |
| Ventana siempre encima molesta | Opciones de ocultar, auto-esconder y modo juego |
| Mac vs Windows | MVP en Windows; separar el código específico de sistema para portar luego |
| Telegram | Depende de internet y de que el PC esté encendido; el token se guarda fuera del código y solo se acepta tu `chat_id` |

## 10. Definición de "terminado" (MVP)

1. Notch funcional con la cara de Eve.
2. Crear tareas y recordatorios hablando o escribiendo.
3. Avisos fiables aunque el panel esté cerrado.
4. Eve responde con su voz y con personalidad de amiga.
5. Te avisa por Telegram si no estás en el PC.
6. Todo lo demás funciona sin internet.

## 11. Próximos pasos inmediatos

**Prioridad acordada (21-11-2026):** primero funcionalidad de punta a punta; el pulido visual se retoma después.

1. **Validar lo recién conectado:** probar desde Eve crear, consultar y borrar eventos de Google Calendar, además de borrar el recordatorio local y arrancar/detener el Pomodoro por voz. Kelvin confirmó que iniciar y terminar el enfoque por voz funciona; falta validar borrado por voz y visibilidad del notch sobre otras aplicaciones.
2. **Cerrar Fase 3:** completar el enrutado y el parser de fechas; las acciones deben reflejarse en la base de datos y Eve solo debe confirmar resultados que sí se ejecutaron. Las consultas de Calendar deben cubrir día, semana y mes actual/siguiente, recorrer todos los calendarios accesibles y no fallar si una frase no contiene un rango reconocido.
3. **Cerrar Fase 2:** validar persistencia, recurrencias, notificaciones y recuperación de avisos con el panel cerrado y después de reiniciar.
4. **Completar Fase 6:** guardar hábitos y progreso; hacer persistente y restaurable el Pomodoro, mostrar su cuenta atrás en la isla y añadir historial/resúmenes.
5. **Continuar Fase 7:** terminar las acciones útiles de Mi PC con lista blanca, vista previa y confirmación para operaciones delicadas.
6. **Después del núcleo funcional:** retomar extras (Telegram, modos de juego y overlay) y dejar el acabado gráfico final para la Fase 9.

**Avance visual (21-11-2026):** se ajustó el notch para quedar centrado y pegado arriba, se compactó la ventana a 640 × 480 y se convirtió en una sola superficie que se expande al abrir. Inicio ahora muestra dos indicadores, el chat rápido y el próximo aviso, con la gestión de recordatorios plegable. Eve pasa al encabezado lateral al abrir, mira el cursor en el panel y hace miradas ocasionales en reposo. Se incorporó Trebuchet MS para los títulos y un verde lima más vivo. Siguen la primera propuesta animada para Hábitos y el Pomodoro visual. El temporizador ya puede arrancar por voz y reflejar su cuenta atrás en el notch; queda validarlo, restaurarlo tras reiniciar y enlazar hábitos a datos persistentes.

**Pendientes surgidos al probar voz (21-11-2026):**
- [~] Borrar un recordatorio propio desde voz o texto; la búsqueda separa fecha y título y ahora tolera una palabra mal transcrita si el resto del título coincide claramente. Falta validar por voz y confirmar que las coincidencias ambiguas sigan pidiendo precisión.
- [~] Las órdenes de crear un «evento» o «cita» en Calendar ahora pasan por la acción real de guardado local + sincronización, en vez de quedar a merced de una respuesta generada por el modelo. Las consultas y el gestor muestran hasta los próximos 60 días; pedir borrar sin especificar muestra opciones y pregunta cuál. Falta probar con Google Calendar conectado y confirmar que el evento aparece en la cuenta correcta.
- [~] «Enfócate 25 minutos» inicia la sesión en el proceso principal; Enfoque y el notch muestran el mismo contador. Falta validar la corrección en la app y restaurar la sesión tras reiniciar.
- [~] Kelvin confirmó que el inicio y el fin del enfoque por voz funcionan. También se agregó pausar; el notch y la vista reciben el estado del mismo temporizador. Falta validar pausa.
- [~] Ajuste de órdenes por voz/texto: el parser del Pomodoro acepta órdenes directas como «enfócate 10 minutos» y números escritos («diez»); «muéstrame mis recordatorios de esta semana» busca en Eve y Google Calendar para la semana actual. Whisper de Jarvis está configurado en español (`es`) y ahora admite `EVE_HEARING_LANGUAGE`; hay que confirmar el texto reconocido que aparece en Eve para distinguir un error de transcripción de uno de interpretación.
- [~] Ampliar consultas de Calendar a «este mes» y «el mes que viene», consultar eventos dentro del rango y evitar el error `startDay` nulo cuando no se detecta una fecha/rango. Añadir ejemplos en Inicio para que Eve sugiera preguntas de semana y mes; falta validarlo con la cuenta conectada, incluido el evento del 27 de noviembre.
- [~] Calendar consultaba solo el calendario predeterminado, por eso podía omitir eventos creados desde el móvil en otro calendario de la misma cuenta. El puente actualizado recorre todos los calendarios accesibles; Kelvin confirmó que la consulta ya ve los eventos. Falta validar el borrado por ID en ese calendario.
- [~] Al borrar un evento recién consultado, Eve ahora reutiliza el ID y el calendario exactos del resultado reciente; la búsqueda por título sigue como respaldo. El puente admite `calendarId` al borrar y el gestor manual también lo envía. Falta validar el borrado desde texto/voz y desde el gestor con el Apps Script actualizado.
- [~] TTS/Voice Studio: Eve captura el fallo y lo registra en la consola, y muestra «Voz no lista» brevemente. El arranque automático existente inicia el servidor puente de Jarvis, no necesariamente Voice Studio; falta comprobar cuál servicio requiere el inicio manual y mejorar estado/reintento o arranque automático según corresponda.
- [~] Se amplió el tiempo de silencio antes de cerrar la captura de voz y se añadió un prompt literal en español rioplatense con vocabulario de Eve para Whisper. La transcripción visible permite comprobar si el fallo ocurre al reconocer o al interpretar; falta validar con varias frases habladas en un ambiente normal.
- [~] En Windows, el notch se fuerza al nivel `screen-saver` y se vuelve a subir al mostrarse o perder foco para mantenerse encima de ventanas normales; falta validarlo con navegador y aplicaciones, incluidos modos de pantalla completa.
- [~] El historial se guarda en SQLite y ahora se restaura en Chat al iniciar; falta confirmar que el último intercambio siga visible tras cerrar y reabrir el panel.
- [~] Se añadieron rutas directas para crear eventos, consultar Calendar y sincronizar a Calendar un recordatorio local referido como «créalo también ahí». Las consultas miran 60 días y las confirmaciones dependen del resultado de la acción; falta validarlas en el dispositivo y en la cuenta real.
- [~] La respuesta reciente de Inicio ahora permanece visible y se puede expandir; la transcripción de voz tiene límite de espera, y frases como «crear un enfoque de 10 mins» activan el temporizador. Falta comprobarlos con voz real.
