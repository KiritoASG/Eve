# Contexto para continuar el proyecto Eve

> Este archivo se generó el 2026-11-20 para transferir el proyecto a otro asistente de IA.
> Léelo completo antes de empezar a trabajar.

---

## 1. ¿Qué es Eve?

Eve es un asistente mascota de escritorio para Windows que vive en el notch superior de la pantalla. Es una **mascota con personalidad de amiga cercana** que puede:

- Recordar tareas y recordatorios
- Conversar en lenguaje natural vía chat
- Persistir datos en SQLite
- Integrarse con Ollama (Qwen 3.5 9B) como cerebro local

**Inspiración:** Troko-Desk (mascota en notch con panel desplegable), pero con personalidad propia, código propio y arte propio.

**Stack:** Electron + HTML/CSS/JS vanilla + better-sqlite3 + Ollama HTTP API.

**Equipo:** Windows, RTX 4060 (8GB VRAM), 16GB RAM, Node.js.

---

## 2. Estado actual del proyecto (noviembre 2026)

### ✅ Lo que SÍ funciona

| Componente | Descripción |
|---|---|
| **Notch** | Ventana transparente sin marco, siempre encima, centrada arriba. Muestra la carita de Eve con un indicador de estado verde. |
| **Panel desplegable** | Al hacer clic en el notch se despliega un panel de 550x420px con menú lateral (8 secciones: Inicio, Chat, Tareas, Hábitos, Enfoque, Correo, Mi PC, Ajustes). |
| **Paleta de colores** | Azul eléctrico (#00b4d8, #0077b6, #48cae4) y negros apagados (#0a0a0f, #12121a, #1a1a28). |
| **Hover con animación** | Al pasar el cursor sobre el notch se expanden botones rápidos (Chat, +1 vaso, Tarea). |
| **Estado de alerta** | Pulso rojo (#ff6b6b) con badge visible cuando hay un recordatorio pendiente. |
| **Mouse ignore** | La ventana transparente deja pasar los clics al escritorio cuando el mouse no está sobre el notch o el panel. |
| **Base de datos SQLite** | 6 tablas: tareas, recordatorios, habitos, habito_log, ajustes, conversacion. 25 valores por defecto en ajustes. |
| **CRUD de tareas** | Crear, listar, completar, eliminar tareas. Conectado a la UI de la sección Tareas. |
| **Chat con Ollama** | Módulo `brain/ollama.js` que se comunica con Ollama vía HTTP API con streaming token por token. |
| **Personalidad** | `personalidad.md` se carga como prompt de sistema en cada turno de chat. |
| **Memoria de conversación** | Últimos 50 mensajes guardados en SQLite se envían como contexto a Ollama. |
| **Dashboard** | Muestra conteo real de tareas pendientes desde la DB. |

### ❌ Lo que NO funciona (problema conocido)

**Chat con Ollama — tokens no llegan al renderer:**
- El chat envía el mensaje a Ollama correctamente.
- Ollama genera la respuesta con streaming.
- Pero los tokens **no aparecen en la UI del chat**. La burbuja de respuesta se queda en blanco o con "...".
- Se probó con `ipcRenderer.send()` + `ipcMain.on()` + `event.reply()` y con `win.webContents.send()`.
- El problema parece ser de sincronización entre el proceso principal y el renderer: los listeners de `ipcRenderer` no reciben los eventos de streaming.
- **Posible causa:** `contextIsolation: false` + `nodeIntegration: true` puede interferir con el sistema de eventos IPC de Electron.
- **Siguiente intento:** Usar `preload.js` con `contextBridge` para un canal IPC más confiable, o usar `BroadcastChannel` como alternativa.

### 📋 Lo que falta por hacer (próximas fases)

| Fase | Estado | Qué falta |
|---|---|---|
| **Fase 2** | Pendiente | Planificador de recordatorios, notificaciones Windows, resumen al despertar, recordatorios recurrentes |
| **Fase 3** | Parcial | Herramientas (tools) para crear tareas/recordatorios por chat, parser de fechas en español, enrutado con reglas rápidas |
| **Fase 3b** | Pendiente | Avisos por Telegram |
| **Fase 3c** | Pendiente | Modo dinámico de modelo (detector de juegos, cambio 9B ↔ 4B) |
| **Fase 3d** | Pendiente | Búsqueda web integrada |
| **Fase 4** | Casi completo | Comportamiento con pantalla completa y varios monitores, opciones en ajustes |
| **Fase 4b** | Pendiente | Overlay en juegos |
| **Fase 5** | Pendiente | Mascota con vida (estados, emociones, voz) |
| **Fase 6** | Pendiente | Hábitos y modo enfoque |
| **Fase 7** | Pendiente | Control del PC (Mi PC) |
| **Fase 8** | Pendiente | Extras (voz, correo, calendario) |
| **Fase 9** | Pendiente | Pulido y entrega (instalador, autoarranque) |

---

## 3. Estructura de archivos del proyecto

```
eve/
├── brain/
│   └── ollama.js          # Comunicación con Ollama HTTP API (streaming)
├── config/
│   └── games.json         # Lista vacía de ejecutables de juegos
├── data/
│   └── eve.db             # Base de datos SQLite (no subir a git)
├── db/
│   ├── database.js        # Esquema SQLite con 6 tablas + valores por defecto
│   ├── tasks.js           # CRUD de tareas
│   ├── reminders.js       # CRUD de recordatorios
│   ├── settings.js        # Leer/guardar ajustes clave-valor
│   └── conversation.js    # Guardar/recuperar historial de chat
├── main/
│   └── index.js           # Proceso principal de Electron (ventana + IPC handlers)
├── renderer/
│   ├── index.html         # Estructura HTML: notch + panel desplegable
│   ├── styles.css         # Tema oscuro azul eléctrico, animaciones, estados
│   └── app.js             # Lógica UI: notch, panel, chat, tareas, hover, alerta
├── .gitignore
├── package.json           # Electron v28, better-sqlite3 v11
├── personalidad.md        # Prompt de personalidad de Eve (amiga cercana)
├── PLAN_ASISTENTE.md      # Plan completo del proyecto con todas las fases
└── README.md
```

---

## 4. Archivos clave y su contenido

### `main/index.js` (241 líneas)

- Crea la ventana del notch: transparente, sin marco, siempre encima, 550x450px, centrada arriba.
- `contextIsolation: false`, `nodeIntegration: true` (para que renderer use `require('electron')`).
- Inicializa la base de datos al arrancar (`db.init()`).
- 20+ IPC handlers:
  - `tasks:*` — getAll, getByEstado, create, update, complete, delete, countByEstado
  - `reminders:*` — getAll, getPending, create, update, delete, markFired
  - `settings:*` — getAll, get, set
  - `conversation:*` — add, getHistory, clear
  - `ollama:*` — isAvailable, getModels, chat (streaming)
- Handler `notch:mouseEvents` — habilita/deshabilita `setIgnoreMouseEvents()` para clicks transparentes.
- Handler `ollama:chat` usa `ipcMain.on()` + `win.webContents.send()` para streaming de tokens.

### `renderer/app.js` (~500 líneas)

- **Mouse ignore:** `setMouseEvents(true/false)` vía IPC. Por defecto ignora mouse; habilita al entrar al notch/panel.
- **Notch:** Clic abre/cierra el panel. Hover muestra botones rápidos.
- **Panel:** Navegación entre 8 secciones. Botón ✕ cierra.
- **Chat:** `sendMessage()` obtiene historial de DB, crea burbuja con "...", envía a Ollama vía `ipcRenderer.send()`, escucha tokens con `ipcRenderer.on()`.
- **Tareas:** Cargar, crear, completar, eliminar tareas conectadas a DB.
- **Alerta:** `triggerAlert()` / `clearAlert()` con pulso rojo y badge.
- **Dashboard:** Muestra conteo real de tareas pendientes.
- **Ojos:** Siguen el cursor del mouse.

### `renderer/styles.css`

- Paleta: azul eléctrico (#00b4d8, #0077b6, #48cae4) + negros (#0a0a0f, #12121a, #1a1a28).
- Notch centrado con mascota SVG (ojos + boca) y estados (happy/thinking/sleeping).
- Panel con animación de despliegue, sidebar 140px, tarjetas dashboard, chat con burbujas.
- Estado de alerta con pulso rojo y badge.
- Hover expand con botones rápidos.

### `brain/ollama.js`

- `loadPersonality()` — lee `personalidad.md` y lo formatea como prompt de sistema.
- `chat(message, history, model)` — envía a `http://localhost:11434/api/chat` con streaming, retorna `AsyncIterable<string>`.
- `isAvailable()` — verifica conexión a Ollama.
- `getAvailableModels()` — lista modelos instalados.
- Modelo por defecto: `qwen3.5:9b`. `keep_alive: "5m"`.

### `db/database.js`

- 6 tablas: tareas, recordatorios, habitos, habito_log, ajustes, conversacion.
- 25 valores por defecto en ajustes (modelos, búsqueda web, overlay, notch, etc.).
- Archivo de DB: `data/eve.db`.

---

## 5. Problemas conocidos y pendientes

1. **Streaming de Ollama no llega al renderer** — El problema principal. Los tokens se generan en el proceso principal pero no llegan a la UI. Se probó con `event.reply()` y `win.webContents.send()`. Posible solución: usar `preload.js` con `contextBridge` o `BroadcastChannel`.

2. **Demo de alerta** — `renderer/app.js` tiene un `setTimeout` de 10s que activa una alerta demo. Quitar cuando se integre el planificador real (Fase 2).

3. **Ajustes sin UI** — Los IPC handlers de settings están listos pero no hay interfaz visual en la sección Ajustes.

4. **Chat usa respuestas simuladas si Ollama falla** — Si Ollama no está disponible, muestra "No puedo conectar con mi cerebro, ¿está Ollama encendido?".

---

## 6. Cómo probar

```bash
npm install
npm start
```

La app abre una ventana transparente en la parte superior de la pantalla con la carita de Eve. Hacé clic para desplegar el panel.

Para probar el chat con Ollama:
```bash
ollama serve          # En una terminal
ollama pull qwen3.5:9b  # Si no tenés el modelo
```

---

## 7. Primeras tareas para el nuevo asistente

1. **Arreglar el streaming de Ollama** — Investigar por qué los tokens no llegan al renderer. Probar con `preload.js` + `contextBridge` o `BroadcastChannel`.
2. **Completar Fase 2** — Planificador de recordatorios con notificaciones de Windows.
3. **Completar Fase 3** — Herramientas (tools) para que Eve cree tareas/recordatorios por chat.
4. **UI de Ajustes** — Crear interfaz visual para leer/guardar valores de settings.

---

## 8. Notas importantes

- **No usar `node_modules/`** — Solo los archivos del proyecto (brain/, db/, main/, renderer/, config/).
- **`data/eve.db`** no se sube a git (está en `.gitignore`).
- El plan completo del proyecto está en `PLAN_ASISTENTE.md` (788 líneas).
- La personalidad de Eve está en `personalidad.md`.
- El proyecto usa JavaScript vanilla, no TypeScript ni frameworks.
