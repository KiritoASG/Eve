require('./load-env');
const { app, BrowserWindow, screen, ipcMain, Notification, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

// Inicializar base de datos
const db = require('../db/database');
const tasks = require('../db/tasks');
const reminders = require('../db/reminders');
const settings = require('../db/settings');
const conversation = require('../db/conversation');

// Inicializar cerebro de Ollama
const ollama = require('../brain/ollama');
const { parseCreateTaskCommand } = require('../brain/task-command');
const { parseCreateReminderCommand } = require('../brain/reminder-command');
const { parseDeleteReminderCommand, parseListReminderCommand, reminderSearchTokens, reminderTokenMatchScore, normalizeReminderText } = require('../brain/reminder-delete-command');
const { parseFocusCommand } = require('../brain/focus-command');
const { parseListTasksCommand, parseCompleteTaskCommand, normalizeTaskText } = require('../brain/task-query-command');
const { parseDeleteTaskCommand } = require('../brain/task-delete-command');
const { parseCalendarQuery, getRequestedCalendarDay, getRequestedCalendarRange } = require('../brain/calendar-query-command');
const { parseCalendarSyncCommand } = require('../brain/calendar-sync-command');
const { createReminderScheduler } = require('./reminder-scheduler');
const googleCalendar = require('./google-calendar');
const { createFocusTimer } = require('./focus-timer');

let notchWindow = null;
let reminderScheduler = null;
let jarvisStartPromise = null;
let voiceShortcutState = { available: false, label: '' };
let recentCalendarResults = { items: [], at: 0 };
const focusTimer = createFocusTimer({
  onChange: state => {
    if (notchWindow && !notchWindow.isDestroyed()) notchWindow.webContents.send('focus:state', state);
  },
  onPhaseEnd: (finishedPhase, state) => {
    if (notchWindow && !notchWindow.isDestroyed()) notchWindow.webContents.send('focus:phase-ended', { finishedPhase, state });
  }
});
const jarvisRoot = process.env.EVE_JARVIS_PATH || null;
const jarvisUrl = new URL('http://127.0.0.1:4700');

function calendarDayKey(value) {
  const date = new Date(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.EVE_CALENDAR_TIMEZONE || 'Europe/Berlin',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date).reduce((output, item) => {
    if (item.type !== 'literal') output[item.type] = item.value;
    return output;
  }, {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

async function listCalendarRange(range) {
  const start = new Date(`${range.startDay}T12:00:00`);
  const end = new Date(`${range.endDay}T12:00:00`);
  const days = Math.round((end - start) / 86400000) + 1;
  if (days <= 14) return googleCalendar.listRange(range.startDay, range.endDay);
  // Para rangos >14 días, dividir en bloques de 14 días y combinar resultados
  const BLOCK_SIZE = 14;
  const allEvents = [];
  const seen = new Set();
  let blockStart = new Date(start);
  while (blockStart <= end) {
    const blockEnd = new Date(Math.min(blockStart.getTime() + (BLOCK_SIZE - 1) * 86400000, end.getTime()));
    const blockStartDay = range.startDay;
    const blockEndDay = String(blockEnd.toISOString()).slice(0, 10);
    const blockRange = { startDay: blockStartDay, endDay: blockEndDay };
    try {
      const { events = [] } = await googleCalendar.listRange(blockRange.startDay, blockRange.endDay);
      for (const ev of events) {
        const key = `${ev.calendarId}|${ev.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          allEvents.push(ev);
        }
      }
    } catch (err) {
      console.error('[Calendar] Error al consultar bloque', blockRange.startDay, blockRange.endDay, err);
    }
    blockStart = new Date(blockStart.getTime() + BLOCK_SIZE * 86400000);
  }
  // Ordenar por fecha
  allEvents.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  return { events: allEvents };
}

async function createReminderRecord(text, dateTime, recurrence = null) {
  const googleConfigured = googleCalendar.isConfigured();
  let calendarEvent = null;
  let googleSyncError = '';
  if (googleConfigured && !recurrence) {
    try {
      calendarEvent = await googleCalendar.createReminder(text, dateTime);
    } catch (error) {
      googleSyncError = error.message;
      console.error('[Calendar] El recordatorio se guardará localmente, pero no se pudo sincronizar:', error);
    }
  }
  try {
    const reminder = reminders.createReminder(text, dateTime, recurrence, calendarEvent?.id || null);
    return { reminder, googleSynced: Boolean(calendarEvent), googleConfigured, googleSyncError };
  } catch (error) {
    if (calendarEvent?.id) {
      try { await googleCalendar.deleteEvent(calendarEvent.id, calendarEvent.calendarId, text, calendarEvent.start || dateTime); }
      catch (rollbackError) { console.error('[Calendar] No pude revertir un evento tras fallar SQLite:', rollbackError); }
    }
    throw error;
  }
}

function calendarSyncNote(result) {
  if (!result?.googleConfigured) return '';
  if (result.googleSynced) return ' y también lo añadí a Google Calendar';
  if (result.googleSyncError) return `; quedó guardado en Eve, pero no pude sincronizarlo con Google Calendar: ${result.googleSyncError}`;
  return '; quedó guardado en Eve, pero la repetición aún no se sincroniza con Google Calendar';
}

async function deleteReminderRecord(id) {
  const reminder = reminders.getReminder(id);
  if (!reminder) return false;
  if (reminder.google_event_id) await googleCalendar.deleteEvent(reminder.google_event_id, null, reminder.texto, reminder.fecha_hora);
  reminders.deleteReminder(id);
  return true;
}

async function updateReminderRecord(id, updates) {
  const current = reminders.getReminder(id);
  if (!current) throw new Error('No encontré ese recordatorio.');
  const nextText = String(updates.texto ?? current.texto).trim();
  const nextDate = updates.fecha_hora ?? current.fecha_hora;
  let movedCalendarEvent = false;
  let renamedCalendarEvent = false;
  if (current.google_event_id) {
    try {
      if (nextDate !== current.fecha_hora) {
        await googleCalendar.moveEvent(current.texto, nextDate);
        movedCalendarEvent = true;
      }
      if (nextText !== current.texto) {
        await googleCalendar.renameEvent(current.google_event_id, nextText);
        renamedCalendarEvent = true;
      }
    } catch (error) {
      if (movedCalendarEvent) {
        try { await googleCalendar.moveEvent(current.texto, current.fecha_hora); }
        catch (rollbackError) { console.error('[Calendar] No pude revertir la fecha tras fallar la edición:', rollbackError); }
      }
      throw error;
    }
  }
  try {
    return reminders.updateReminder(id, { ...updates, texto: nextText, fecha_hora: nextDate });
  } catch (error) {
    if (current.google_event_id) {
      if (renamedCalendarEvent) {
        try { await googleCalendar.renameEvent(current.google_event_id, current.texto); }
        catch (rollbackError) { console.error('[Calendar] No pude revertir el título tras fallar SQLite:', rollbackError); }
      }
      if (movedCalendarEvent) {
        try { await googleCalendar.moveEvent(current.texto, current.fecha_hora); }
        catch (rollbackError) { console.error('[Calendar] No pude revertir la fecha tras fallar SQLite:', rollbackError); }
      }
    }
    throw error;
  }
}

function jarvisRequest(route, { method = 'GET', body = null, contentType = 'application/json', timeout = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const endpoint = new URL(route, jarvisUrl);
    const request = http.request(endpoint, {
      method,
      headers: body ? { 'Content-Type': contentType, 'Content-Length': body.length } : {}
    }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({
        status: response.statusCode || 0,
        contentType: response.headers['content-type'] || '',
        body: Buffer.concat(chunks)
      }));
    });
    request.setTimeout(timeout, () => request.destroy(new Error('El servicio local de voz tardó demasiado.')));
    request.on('error', reject);
    if (body) request.write(body);
    request.end();
  });
}

async function ensureJarvisServer() {
  try {
    const response = await jarvisRequest('/settings', { timeout: 2500 });
    if (response.status === 200) return;
  } catch (_) {
    // Se inicia el puente local si todavía no está escuchando.
  }

  if (!jarvisStartPromise) {
    jarvisStartPromise = (async () => {
      const root = jarvisRoot || path.join(app.getPath('home'), 'Downloads', 'jarvis');
      const script = path.join(root, 'server.py');
      if (!fs.existsSync(script)) {
        throw new Error(`No encuentro Jarvis en ${root}. Configura EVE_JARVIS_PATH para indicar su carpeta.`);
      }

      const python = process.env.EVE_JARVIS_PYTHON || 'python';
      const child = spawn(python, [script], {
        cwd: root,
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      });
      let launchError = null;
      child.once('error', error => { launchError = error; });
      child.unref();

      const deadline = Date.now() + 45000;
      let lastError;
      while (Date.now() < deadline) {
        if (launchError) throw new Error(`No se pudo iniciar Python (${launchError.message}).`);
        try {
          const response = await jarvisRequest('/settings', { timeout: 1500 });
          if (response.status === 200) return;
          lastError = new Error(`Jarvis respondió HTTP ${response.status}.`);
        } catch (error) {
          lastError = error;
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
      throw new Error(`No pude iniciar el servicio de voz de Jarvis: ${lastError?.message || 'tiempo agotado'}`);
    })().finally(() => { jarvisStartPromise = null; });
  }
  return jarvisStartPromise;
}

if (process.platform === 'win32') {
  // Electron recomienda asignar un AppUserModelId durante desarrollo para los avisos nativos.
  app.setAppUserModelId(process.execPath);
}

function createNotch() {
  const display = screen.getPrimaryDisplay();
  const { x: displayX, y: displayY, width: screenWidth } = display.bounds;

  notchWindow = new BrowserWindow({
    width: 640,
    height: 480,
    x: displayX + Math.floor((screenWidth - 640) / 2),
    y: displayY,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    hasShadow: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    },
    show: false
  });

  const keepNotchOnTop = () => {
    if (!notchWindow || notchWindow.isDestroyed()) return;
    notchWindow.setAlwaysOnTop(true, process.platform === 'win32' ? 'screen-saver' : 'floating');
    if (notchWindow.isVisible()) notchWindow.moveTop();
  };
  keepNotchOnTop();

  // El permiso de micrófono solo se concede a la ventana de Eve; la escucha
  // comienza por una acción explícita: botón o atajo global.
  notchWindow.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(webContents === notchWindow.webContents && permission === 'media');
  });

  notchWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  
  notchWindow.once('ready-to-show', () => {
    keepNotchOnTop();
    notchWindow.show();
    keepNotchOnTop();
  });

  // El panel se repliega al cambiar a otra ventana; la isla queda visible.
  notchWindow.on('blur', () => {
    if (notchWindow && !notchWindow.isDestroyed()) {
      notchWindow.webContents.send('panel:blur');
      keepNotchOnTop();
    }
  });
  notchWindow.on('show', keepNotchOnTop);
  notchWindow.on('restore', keepNotchOnTop);

  notchWindow.webContents.once('did-finish-load', () => {
    notchWindow.webContents.send('voice:shortcut-status', voiceShortcutState);
    if (reminderScheduler) return;
    reminderScheduler = createReminderScheduler({
      reminders,
      onDue: (items, { startup }) => {
        const firstMessages = items.slice(0, 3).map(item => item.texto);
        const body = items.length === 1
          ? items[0].texto
          : `${items.length} avisos pendientes: ${firstMessages.join(' · ')}${items.length > 3 ? '…' : ''}`;

        if (Notification.isSupported()) {
          const notification = new Notification({
            title: items.length === 1 ? 'Eve tiene un recordatorio' : 'Eve tiene avisos pendientes',
            body,
            silent: false
          });
          notification.on('failed', (_event, error) => console.error('[Recordatorios] Falló la notificación:', error));
          notification.on('click', () => {
            if (notchWindow && !notchWindow.isDestroyed()) {
              notchWindow.show();
              notchWindow.focus();
            }
          });
          notification.show();
        }

        if (notchWindow && !notchWindow.isDestroyed()) {
          notchWindow.webContents.send('reminders:due', { items, startup });
        }
      }
    });
    reminderScheduler.start();
  });

  // Manejar ignoreMouse desde el renderer para áreas específicas
  ipcMain.on('notch:setIgnoreMouse', (event, { ignore, bounds }) => {
    if (!notchWindow) return;
    // No hacemos nada aquí; el renderer controla con mouseMove
  });

  // El renderer notará cuando el mouse entre/salga del notch y panel
  // y pedirá activar/desactivar ignoreMouse para toda la ventana
  ipcMain.on('notch:mouseEvents', (event, enabled) => {
    if (!notchWindow) return;
    if (enabled) {
      notchWindow.setIgnoreMouseEvents(false);
    } else {
      notchWindow.setIgnoreMouseEvents(true, { forward: true });
    }
  });

  notchWindow.on('closed', () => {
    notchWindow = null;
  });
}

// ============================================
// IPC HANDLERS — Tareas
// ============================================

ipcMain.handle('tasks:getAll', () => {
  return tasks.getTasks();
});

ipcMain.handle('tasks:getByEstado', (event, estado) => {
  return tasks.getTasksByEstado(estado);
});

ipcMain.handle('tasks:create', (event, { titulo, notas }) => {
  return tasks.createTask(titulo, notas);
});

ipcMain.handle('tasks:update', (event, { id, updates }) => {
  return tasks.updateTask(id, updates);
});

ipcMain.handle('tasks:complete', (event, id) => {
  return tasks.completeTask(id);
});

// Voz local: Whisper de Jarvis escucha y su endpoint /speak usa Voice Studio.
ipcMain.handle('voice:hear', async (_event, audioBytes) => {
  await ensureJarvisServer();
  const wav = Buffer.from(audioBytes);
  if (wav.length < 44 || wav.length > 12 * 1024 * 1024) {
    throw new Error('La grabación no tiene un tamaño de audio válido.');
  }
  const response = await jarvisRequest('/hear?model=main', {
    method: 'POST', body: wav, contentType: 'audio/wav', timeout: 60000
  });
  const result = JSON.parse(response.body.toString('utf8') || '{}');
  if (response.status < 200 || response.status >= 300) {
    throw new Error(result.error || 'Jarvis no pudo reconocer la voz.');
  }
  return result;
});

ipcMain.handle('voice:speak', async (_event, text) => {
  const value = String(text || '').trim();
  if (!value) throw new Error('No hay texto para sintetizar.');
  if (value.length > 600) throw new Error('El fragmento de voz supera los 600 caracteres.');
  await ensureJarvisServer();
  const response = await jarvisRequest('/speak', {
    method: 'POST', body: Buffer.from(JSON.stringify({ text: value }), 'utf8'), timeout: 120000
  });
  if (response.status < 200 || response.status >= 300) {
    let detail = 'Voice Studio no pudo crear el audio.';
    try { detail = JSON.parse(response.body.toString('utf8')).error || detail; } catch (_) {}
    throw new Error(detail);
  }
  return { audio: response.body.toString('base64'), contentType: response.contentType || 'audio/wav' };
});

ipcMain.handle('tasks:delete', (event, id) => {
  tasks.deleteTask(id);
  return true;
});

ipcMain.handle('tasks:countByEstado', () => {
  return tasks.countTasksByEstado();
});

// ============================================
// IPC HANDLERS — Recordatorios
// ============================================

ipcMain.handle('reminders:getAll', () => {
  return reminders.getReminders();
});

ipcMain.handle('reminders:getPending', () => {
  return reminders.getPendingReminders();
});

ipcMain.handle('reminders:create', async (event, { texto, fechaHora, recurrencia }) => {
  return createReminderRecord(texto, fechaHora, recurrencia);
});

ipcMain.handle('reminders:update', async (event, { id, updates }) => {
  const reminder = await updateReminderRecord(id, updates);
  if (!event.sender.isDestroyed()) event.sender.send('reminders:changed');
  return reminder;
});

ipcMain.handle('reminders:delete', async (event, id) => {
  return deleteReminderRecord(id);
});

ipcMain.handle('calendar:getStatus', () => ({ configured: googleCalendar.isConfigured() }));
ipcMain.handle('calendar:listUpcoming', async (_event, days) => googleCalendar.listUpcoming(days));
ipcMain.handle('calendar:deleteEvent', async (_event, eventId, calendarId, title, start) => googleCalendar.deleteEvent(eventId, calendarId, title, start));

ipcMain.handle('focus:getState', () => focusTimer.getState());
ipcMain.handle('focus:start', (_event, { minutes, intention }) => focusTimer.start(minutes, intention));
ipcMain.handle('focus:toggle', (_event, { minutes, breakMinutes, intention }) => focusTimer.toggle(minutes, breakMinutes, intention));
ipcMain.handle('focus:reset', () => focusTimer.reset());

ipcMain.handle('reminders:markFired', (event, id) => {
  return reminders.markAsFired(id);
});

// ============================================
// IPC HANDLERS — Ajustes
// ============================================

ipcMain.handle('settings:getAll', () => {
  return settings.getAllSettings();
});

ipcMain.handle('settings:get', (event, clave) => {
  return settings.getSetting(clave);
});

ipcMain.handle('settings:set', (event, { clave, valor }) => {
  return settings.setSetting(clave, valor);
});

// ============================================
// IPC HANDLERS — Conversación
// ============================================

ipcMain.handle('conversation:add', (event, { rol, contenido }) => {
  return conversation.addMessage(rol, contenido);
});

ipcMain.handle('conversation:getHistory', (event, limit) => {
  return conversation.getHistory(limit || 50);
});

ipcMain.handle('conversation:clear', () => {
  conversation.clearHistory();
  return true;
});

// ============================================
// IPC HANDLERS — Ollama
// ============================================

// Verificar si Ollama está disponible
ipcMain.handle('ollama:isAvailable', async () => {
  return await ollama.isAvailable();
});

// Obtener modelos disponibles
ipcMain.handle('ollama:getModels', async () => {
  return await ollama.getAvailableModels();
});

// Chat con streaming: cada evento vuelve al renderer que inició la solicitud.
ipcMain.on('ollama:chat', async (event, { requestId, message, history }) => {
  const sender = event.sender;
  const sendStreamEvent = (type, data) => {
    if (!sender.isDestroyed()) {
      sender.send('ollama:stream', { requestId, type, data });
    }
  };

  if (typeof requestId !== 'string' || !requestId) return;
  console.log('[Ollama IPC] Recibido mensaje:', message);
  console.log('[Ollama IPC] Historial:', JSON.stringify(history).substring(0, 200));

  const sendDirectResponse = (response) => {
    sendStreamEvent('start');
    sendStreamEvent('token', response);
    sendStreamEvent('done', response);
  };

  // Las órdenes de enfoque activan el mismo temporizador que controla la UI;
  // el renderer sigue vivo cuando el notch está contraído.
  console.log('[Focus] Mensaje recibido:', message);
  const focusCommand = parseFocusCommand(message);
  console.log('[Focus] Resultado del parser:', focusCommand);
  if (focusCommand) {
    if (focusCommand.action === 'stop') {
      const previous = focusTimer.getState();
      if (!previous.sessionStarted) sendDirectResponse('No hay ningún enfoque activo para terminar.');
      else {
        focusTimer.reset();
        sendDirectResponse('Enfoque terminado. El contador se detuvo.');
      }
      return;
    }
    if (focusCommand.action === 'pause') {
      const previous = focusTimer.getState();
      if (!previous.running) sendDirectResponse('El enfoque ya está pausado.');
      else {
        focusTimer.pause();
        sendDirectResponse('Enfoque pausado. Puedes reanudarlo desde el notch o desde Enfoque.');
      }
      return;
    }
    if (focusCommand.error) {
      sendDirectResponse(focusCommand.error);
      return;
    }
    focusTimer.start(focusCommand.minutes, focusCommand.intention);
    sendDirectResponse(`Listo, empieza un bloque de enfoque de ${focusCommand.minutes} minutos${focusCommand.intention ? ` para ${focusCommand.intention}` : ''}.`);
    return;
  }

  // Borrado local y verificable: solo se confirma después de eliminar la fila.
  const deleteReminderCommand = parseDeleteReminderCommand(message);
  if (deleteReminderCommand) {
    const recentItems = Date.now() - recentCalendarResults.at <= 10 * 60 * 1000
      ? recentCalendarResults.items
      : [];
    if (deleteReminderCommand.refersToPrevious || (deleteReminderCommand.latest && !deleteReminderCommand.title && recentItems.length)) {
      if (recentItems.length === 1) {
        const target = recentItems[0];
        try {
          if (target.source === 'eve' && target.reminderId) {
            await deleteReminderRecord(target.reminderId);
            if (!sender.isDestroyed()) sender.send('reminders:changed');
          } else if (target.id) {
            await googleCalendar.deleteEvent(target.id, target.calendarId, target.title, target.start);
            if (target.id) {
              const deletedLocal = reminders.deleteReminderByGoogleEventId(target.id);
              if (deletedLocal) console.log('[Calendar] Registro local eliminado por google_event_id:', target.id);
            }
            if (!sender.isDestroyed()) sender.send('reminders:changed');
          } else {
            sendDirectResponse('No pude identificar el evento anterior con seguridad. Dime su título.');
            return;
          }
          if (!sender.isDestroyed()) sender.send('calendar:refresh');
          recentCalendarResults = { items: [], at: 0 };
          const location = target.source === 'eve'
            ? (target.linkedToCalendar ? ' de Eve y Google Calendar' : ' de Eve')
            : ' de Google Calendar';
          sendDirectResponse(`Listo, borré “${target.title}”${location}.`);
        } catch (error) {
          console.error('[Calendar] No pude borrar el evento mencionado:', error);
          sendDirectResponse(`No pude confirmar el borrado de “${target.title}”. ${error.message}`);
        }
        return;
      }
      if (recentItems.length > 1) {
        const choices = recentItems.slice(0, 8).map(item => `“${item.title}” (${new Date(item.start).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })})`);
        sendDirectResponse(`Veo varios eventos recientes. ¿Cuál quieres borrar: ${choices.join('; ')}?`);
        return;
      }
    }
    const pending = reminders.getPendingReminders();
    const calendarTitle = deleteReminderCommand.title
      .replace(/\b(?:pasado\s+mañana|mañana|ayer|anoche|hoy)\b/gi, ' ')
      .replace(/\b(?:el\s+)?\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/gi, ' ')
      .replace(/\b(?:a\s+las?\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm|hs|h|horas)?\b/gi, ' ')
      .replace(/\b(?:de|por)\s+la\s+(?:mañana|tarde|noche)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const queryTokens = reminderSearchTokens(calendarTitle);
    const query = normalizeReminderText(deleteReminderCommand.title);
    const requestedDay = getRequestedCalendarDay(deleteReminderCommand.title);
    if (!queryTokens.length) {
      const horizon = Date.now() + 60 * 24 * 60 * 60 * 1000;
      let localOptions = pending.filter(item => {
        const time = new Date(item.fecha_hora).getTime();
        return time >= Date.now() && time <= horizon;
      });
      if (requestedDay) localOptions = localOptions.filter(item => calendarDayKey(item.fecha_hora) === requestedDay);
      let calendarOptions = [];
      if (googleCalendar.isConfigured()) {
        try {
          const { events = [] } = await googleCalendar.listUpcoming(60);
          const linkedIds = new Set(localOptions.map(item => item.google_event_id).filter(Boolean));
          calendarOptions = events
            .filter(item => !linkedIds.has(item.id))
            .filter(item => {
              const calId = String(item.calendarId || '').toLowerCase();
              if (calId.includes('holiday') || /@\s*group\.v\.calendar\.google\.com/.test(calId)) return false;
              return true;
            })
            .filter(item => !requestedDay || String(item.start || '').slice(0, 10) === requestedDay);
        } catch (err) {
          console.error('[Calendar] No pude consultar eventos para elegir cuál borrar:', err);
        }
      }
      const options = [
        ...localOptions.map(item => ({ title: item.texto, start: item.fecha_hora })),
        ...calendarOptions.map(item => ({ title: item.summary || 'Evento sin título', start: item.start }))
      ];
      if (!options.length) {
        sendDirectResponse('No encontré recordatorios próximos para borrar. Dime el nombre de un evento o recordatorio concreto si está fuera de los próximos 60 días.');
        return;
      }
      const choices = options.slice(0, 8).map(item => {
        const date = new Date(item.start).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        return `“${item.title}” (${date})`;
      });
      sendDirectResponse(`¿Cuál quieres borrar? Veo: ${choices.join('; ')}. Dime el título, y si hace falta la fecha.`);
      return;
    }
    let matches = queryTokens.length
      ? pending.filter(reminder => reminderTokenMatchScore(queryTokens, reminderSearchTokens(reminder.texto)) >= 0.70)
      : pending;
    if (requestedDay) {
      matches = matches.filter(reminder => calendarDayKey(reminder.fecha_hora) === requestedDay);
    }

    if (matches.length === 0) {
      if (queryTokens.length && googleCalendar.isConfigured()) {
        try {
          const recentCalendarMatches = recentItems.filter(item =>
            item.source === 'calendar' && item.id &&
            reminderTokenMatchScore(queryTokens, reminderSearchTokens(item.title)) >= 0.70 &&
            (!requestedDay || String(item.start || '').slice(0, 10) === requestedDay)
          );
          if (recentCalendarMatches.length === 1) {
            const event = recentCalendarMatches[0];
            const result = await googleCalendar.deleteEvent(event.id, event.calendarId, event.summary, event.start);
            console.log('[Calendar] Borrado confirmado por Google:', JSON.stringify(result));
            if (event.id) {
              const deletedLocal = reminders.deleteReminderByGoogleEventId(event.id);
              if (deletedLocal) console.log('[Calendar] Registro local eliminado por google_event_id:', event.id);
            }
            if (!sender.isDestroyed()) {
              sender.send('reminders:changed');
              sender.send('calendar:refresh');
            }
            recentCalendarResults = { items: [], at: 0 };
            sendDirectResponse(`Listo, borré “${event.title}” de Google Calendar.`);
            return;
          }
          if (recentCalendarMatches.length > 1) {
            sendDirectResponse(`Veo varios eventos recientes que coinciden: ${recentCalendarMatches.slice(0, 5).map(item => `“${item.title}”`).join(', ')}. Dime cuál quieres borrar e indica la fecha.`);
            return;
          }
          const { events = [] } = await googleCalendar.listUpcoming(60);
          let calendarMatches = events.filter(item => {
            const calId = String(item.calendarId || '').toLowerCase();
            if (calId.includes('holiday') || /@\s*group\.v\.calendar\.google\.com/.test(calId)) return false;
            return true;
          }).filter(item =>
            reminderTokenMatchScore(queryTokens, reminderSearchTokens(item.summary)) >= 0.70
          );
          if (requestedDay) calendarMatches = calendarMatches.filter(item => String(item.start || '').slice(0, 10) === requestedDay);
          if (calendarMatches.length === 1) {
            const event = calendarMatches[0];
            const result = await googleCalendar.deleteEvent(event.id, event.calendarId, event.summary, event.start);
            console.log('[Calendar] Borrado confirmado por Google:', JSON.stringify(result));
            if (event.id) {
              const deletedLocal = reminders.deleteReminderByGoogleEventId(event.id);
              if (deletedLocal) console.log('[Calendar] Registro local eliminado por google_event_id:', event.id);
            }
            if (!sender.isDestroyed()) {
              sender.send('reminders:changed');
              sender.send('calendar:refresh');
            }
            sendDirectResponse(`Listo, borré “${event.summary}” de Google Calendar.`);
            return;
          }
          if (calendarMatches.length > 1) {
            sendDirectResponse(`Encontré varios eventos que coinciden en Google Calendar: ${calendarMatches.slice(0, 5).map(item => `“${item.summary}”`).join(', ')}. Dime cuál quieres borrar e indica la fecha.`);
            return;
          }
          try {
            const deleted = await googleCalendar.deleteEventByTitle(calendarTitle, requestedDay);
            console.log('[Calendar] Borrado por título confirmado por Google:', JSON.stringify(deleted));
            if (deleted && deleted.id) {
              const deletedLocal = reminders.deleteReminderByGoogleEventId(deleted.id);
              if (deletedLocal) console.log('[Calendar] Registro local eliminado por google_event_id:', deleted.id);
            }
            if (!sender.isDestroyed()) {
              sender.send('reminders:changed');
              sender.send('calendar:refresh');
            }
            const deletedTitle = (deleted && deleted.summary) || calendarTitle;
            sendDirectResponse(`Listo, borré "${deletedTitle}" de Google Calendar.`);
            return;
          } catch (titleError) {
            if (/eventos? con ese nombre en varias fechas/i.test(titleError.message)) {
              sendDirectResponse(`${titleError.message} Dime también el día del evento.`);
              return;
            }
            if (!/no encontr[eé] ese evento/i.test(titleError.message)) {
              console.error('[Calendar] No pude borrar por título:', titleError);
              sendDirectResponse(`No pude borrar ese evento de Google Calendar: ${titleError.message}`);
              return;
            }
          }
        } catch (err) {
          console.error('[Calendar] No pude buscar el evento para borrarlo:', err);
          sendDirectResponse(`No pude buscar en Google Calendar ahora: ${err.message}`);
          return;
        }
      }
      sendDirectResponse(query
        ? `No encontré un recordatorio pendiente ni un evento de Google Calendar que coincida con “${deleteReminderCommand.title}”.`
        : 'No tienes recordatorios pendientes para borrar.');
      return;
    }
    if (matches.length > 1) {
      const options = matches.slice(0, 5).map(item => `“${item.texto}”`).join(', ');
      sendDirectResponse(`Encontré varios recordatorios: ${options}. Dime cuál quieres borrar por su nombre.`);
      return;
    }

    try {
      const reminder = matches[0];
      await deleteReminderRecord(reminder.id);
      if (!sender.isDestroyed()) sender.send('reminders:changed');
      sendDirectResponse(`Listo, borré el recordatorio “${reminder.texto}”${reminder.google_event_id ? ' de Eve y Google Calendar' : ''}.`);
    } catch (err) {
      console.error('[Recordatorios] No se pudo borrar el recordatorio:', err);
      sendStreamEvent('error', 'No pude borrar el recordatorio. Sigue guardado; inténtalo de nuevo.');
    }
    return;
  }

  const recentConversation = conversation.getHistory(6).map(item => item.contenido).join(' ');
  const calendarContext = /\b(?:google\s+calendar|calendar|calendario)\b/i.test(recentConversation);
  if (parseCalendarSyncCommand(message, calendarContext)) {
    if (!googleCalendar.isConfigured()) {
      sendDirectResponse('Google Calendar no está conectado; no añadí el evento.');
      return;
    }
    const horizon = Date.now() + 60 * 24 * 60 * 60 * 1000;
    const candidates = reminders.getPendingReminders()
      .filter(item => !item.google_event_id && !item.recurrencia && new Date(item.fecha_hora).getTime() <= horizon)
      .sort((a, b) => b.id - a.id);
    if (candidates.length > 1) {
      sendDirectResponse(`¿Cuál quieres añadir a Calendar? Veo: ${candidates.slice(0, 6).map(item => `“${item.texto}”`).join(', ')}.`);
      return;
    }
    if (!candidates.length) {
      sendDirectResponse('No encontré un recordatorio local pendiente para sincronizar. Dime el título del evento que quieres añadir a Calendar.');
      return;
    }
    try {
      const reminder = candidates[0];
      const { events = [] } = await googleCalendar.listUpcoming(60);
      const existingEvents = events.filter(item =>
        String(item.summary || '').trim().toLocaleLowerCase('es') === reminder.texto.trim().toLocaleLowerCase('es')
        && String(item.start || '').slice(0, 10) === calendarDayKey(reminder.fecha_hora)
      );
      if (existingEvents.length > 1) {
        sendDirectResponse(`Ya encontré varios eventos “${reminder.texto}” en Calendar. Dime cuál fecha quieres vincular.`);
        return;
      }
      if (existingEvents.length === 1) {
        reminders.updateReminder(reminder.id, { google_event_id: existingEvents[0].id });
        if (!sender.isDestroyed()) sender.send('reminders:changed');
        sendDirectResponse(`“${reminder.texto}” ya estaba en Google Calendar; lo vinculé con Eve.`);
        return;
      }
      const event = await googleCalendar.createReminder(reminder.texto, reminder.fecha_hora);
      reminders.updateReminder(reminder.id, { google_event_id: event.id });
      if (!sender.isDestroyed()) sender.send('reminders:changed');
      sendDirectResponse(`Añadí “${reminder.texto}” a Google Calendar.`);
    } catch (error) {
      console.error('[Calendar] No pude sincronizar el recordatorio local:', error);
      sendDirectResponse(`No pude añadir ese evento a Google Calendar: ${error.message}`);
    }
    return;
  }

  if (parseListReminderCommand(message)) {
    const range = getRequestedCalendarRange(message);
    const now = Date.now();
    const horizon = now + 60 * 24 * 60 * 60 * 1000;
    let localItems = reminders.getPendingReminders().filter(item => {
      if (range) {
        const day = calendarDayKey(item.fecha_hora);
        return day >= range.startDay && day <= range.endDay;
      }
      const timestamp = new Date(item.fecha_hora).getTime();
      return timestamp >= now && timestamp <= horizon;
    });
    let calendarEvents = [];
    let calendarError = googleCalendar.isConfigured() ? '' : 'Google Calendar no está configurado en Eve.';
    if (googleCalendar.isConfigured()) {
      try {
        const result = range
          ? await listCalendarRange(range)
          : await googleCalendar.listUpcoming(60);
        calendarEvents = result.events || [];
      } catch (error) {
        calendarError = error.message;
      }
    }
    const linkedIds = new Set(localItems.map(item => item.google_event_id).filter(Boolean));
    const localSignatures = new Set(localItems.map(item => `${item.texto.trim().toLocaleLowerCase('es')}|${calendarDayKey(item.fecha_hora)}`));
    calendarEvents = calendarEvents
      .filter(item => item.id && !linkedIds.has(item.id))
      .filter(item => !localSignatures.has(`${String(item.summary || '').trim().toLocaleLowerCase('es')}|${String(item.start || '').slice(0, 10)}`));
    const combined = [
      ...localItems.map(item => ({ texto: item.texto, fecha_hora: item.fecha_hora, all_day: false, source: 'Eve' })),
      ...calendarEvents.map(item => ({ texto: item.summary || 'Evento sin título', fecha_hora: item.start, all_day: item.all_day, source: 'Calendar' }))
    ].sort((a, b) => new Date(a.fecha_hora) - new Date(b.fecha_hora));
    recentCalendarResults = {
      items: [
        ...localItems.map(item => ({ title: item.texto, start: item.fecha_hora, source: 'eve', reminderId: item.id, linkedToCalendar: Boolean(item.google_event_id) })),
            ...calendarEvents.map(item => ({ title: item.summary || 'Evento sin título', start: item.start, source: 'calendar', id: item.id, calendarId: item.calendarId }))
      ],
      at: Date.now()
    };

    if (!sender.isDestroyed()) sender.send('calendar:showEvents', {
      events: calendarEvents,
      requestedRange: range,
      calendarError
    });

    const formatted = combined.slice(0, 16).map(item => {
      const date = item.all_day
        ? new Date(`${String(item.fecha_hora).slice(0, 10)}T12:00:00`).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })
        : new Date(item.fecha_hora).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
      return `“${item.texto}” — ${date} (${item.source})`;
    });
    const period = range?.label || 'los próximos 60 días';
    const response = formatted.length
      ? `Tus recordatorios para ${period}: ${formatted.join('; ')}.${calendarError ? ` No pude consultar Calendar: ${calendarError}` : ''}`
      : `No encontré recordatorios para ${period}.${calendarError ? ` No pude consultar Calendar: ${calendarError}` : ''}`;
    sendDirectResponse(response);
    return;
  }

  const calendarQuery = parseCalendarQuery(message);
  if (calendarQuery) {
    if (!googleCalendar.isConfigured()) {
      sendDirectResponse('Todavía no tengo Google Calendar conectado en Eve.');
      return;
    }
    try {
      const requestedRange = getRequestedCalendarRange(calendarQuery.dayPhrase);
      const requestedDay = requestedRange && requestedRange.startDay === requestedRange.endDay
        ? requestedRange.startDay
        : null;
      const { events = [] } = requestedRange
        ? await listCalendarRange(requestedRange)
        : await googleCalendar.listUpcoming(60);
      const matches = requestedRange ? events : events.slice(0, 8);
      recentCalendarResults = {
        items: matches.map(item => ({ title: item.summary || 'Evento sin título', start: item.start, source: 'calendar', id: item.id, calendarId: item.calendarId })),
        at: Date.now()
      };
      if (!sender.isDestroyed()) sender.send('calendar:showEvents', { events: matches, requestedDay, requestedRange });
      if (!matches.length) {
        sendDirectResponse(requestedDay
          ? `No veo eventos en Google Calendar para el ${new Date(`${requestedDay}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'long' })}.`
          : requestedRange
            ? `No veo eventos en Google Calendar para ${requestedRange.label}.`
            : 'No veo próximos eventos en Google Calendar durante los próximos 60 días.');
        return;
      }
      const lines = matches.slice(0, 16).map(item => {
        const start = String(item.start || '');
        const day = new Date(`${start.slice(0, 10)}T12:00:00`).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
        const time = start.includes('T')
          ? new Date(start).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
          : 'todo el día';
        return `• ${item.summary || 'Sin título'} — ${day}, ${time}`;
      });
      sendDirectResponse(`En Google Calendar ${requestedDay ? 'ese día tienes' : requestedRange ? `para ${requestedRange.label} tienes` : 'tus próximos eventos son'}:\n${lines.join('\n')}`);
    } catch (err) {
      console.error('[Calendar] No pude consultar Google Calendar:', err);
      sendDirectResponse(`No pude consultar Google Calendar ahora: ${err.message}`);
    }
    return;
  }

  if (parseListTasksCommand(message)) {
    const pendingTasks = tasks.getTasksByEstado('pendiente');
    const response = pendingTasks.length
      ? `Tienes ${pendingTasks.length} tarea${pendingTasks.length === 1 ? '' : 's'} pendiente${pendingTasks.length === 1 ? '' : 's'}: ${pendingTasks.slice(0, 8).map(task => `“${task.titulo}”`).join(', ')}.`
      : 'No tienes tareas pendientes.';
    sendDirectResponse(response);
    return;
  }

  const completeTaskCommand = parseCompleteTaskCommand(message);
  if (completeTaskCommand) {
    const pendingTasks = tasks.getTasksByEstado('pendiente');
    const query = normalizeTaskText(completeTaskCommand.title);
    if (!query) {
      sendDirectResponse('¿Cuál tarea completaste? Dime su nombre y la marco como hecha.');
      return;
    }
    const matches = pendingTasks.filter(task => {
      const title = normalizeTaskText(task.titulo);
      return title === query || title.includes(query) || query.includes(title);
    });
    if (matches.length === 0) {
      sendDirectResponse(`No encontré una tarea pendiente que coincida con “${completeTaskCommand.title}”.`);
      return;
    }
    if (matches.length > 1) {
      sendDirectResponse(`Encontré varias tareas: ${matches.slice(0, 5).map(task => `“${task.titulo}”`).join(', ')}. Dime cuál terminaste.`);
      return;
    }
    try {
      const task = tasks.completeTask(matches[0].id);
      if (!sender.isDestroyed()) sender.send('tasks:changed');
      sendDirectResponse(`¡Hecho! Marqué “${task.titulo}” como completada.`);
    } catch (err) {
      console.error('[Tareas] No se pudo completar la tarea desde el chat:', err);
      sendStreamEvent('error', 'No pude actualizar esa tarea; sigue pendiente. Inténtalo de nuevo.');
    }
    return;
  }

  // Borrado real de tareas: se elimina de SQLite y se notifica al renderer.
  const deleteTaskCommand = parseDeleteTaskCommand(message);
  if (deleteTaskCommand) {
    const pendingTasks = tasks.getTasksByEstado('pendiente');
    if (!pendingTasks.length) {
      sendDirectResponse('No tienes tareas pendientes para borrar.');
      return;
    }
    if (!deleteTaskCommand.title) {
      sendDirectResponse('¿Cuál tarea quieres borrar? Dime su nombre.');
      return;
    }
    const query = normalizeTaskText(deleteTaskCommand.title);
    if (!query) {
      sendDirectResponse('¿Cuál tarea quieres borrar? Dime su nombre.');
      return;
    }
    const matches = pendingTasks.filter(task => {
      const title = normalizeTaskText(task.titulo);
      return title === query || title.includes(query) || query.includes(title);
    });
    if (matches.length === 0) {
      sendDirectResponse(`No encontré una tarea pendiente que coincida con “${deleteTaskCommand.title}”.`);
      return;
    }
    if (matches.length > 1) {
      sendDirectResponse(`Encontré varias tareas: ${matches.slice(0, 5).map(task => `“${task.titulo}”`).join(', ')}. Dime cuál quieres borrar.`);
      return;
    }
    try {
      const task = matches[0];
      tasks.deleteTask(task.id);
      if (!sender.isDestroyed()) sender.send('tasks:changed');
      sendDirectResponse(`Listo, borré la tarea “${task.titulo}”.`);
    } catch (err) {
      console.error('[Tareas] No se pudo borrar la tarea desde el chat:', err);
      sendStreamEvent('error', 'No pude borrar esa tarea; sigue en la lista. Inténtalo de nuevo.');
    }
    return;
  }

  // Los recordatorios explícitos se guardan localmente antes de responder; no
  // dejamos que el modelo confirme una acción que la base de datos no realizó.
  const reminderCommand = parseCreateReminderCommand(message);
  if (reminderCommand) {
    let response;
    if (reminderCommand.needsTitle) {
      response = reminderCommand.calendarEvent ? '¿Qué evento quieres crear en Calendar?' : '¿Qué quieres que te recuerde?';
    } else if (reminderCommand.needsDate) {
      response = reminderCommand.calendarEvent
        ? `¿Para qué día y hora creo el evento “${reminderCommand.title}” en Calendar?`
        : `¿Para qué día y hora programo el recordatorio de “${reminderCommand.title}”?`;
    } else {
      try {
        const reminderResult = await createReminderRecord(reminderCommand.title, reminderCommand.dueAt);
        const { reminder } = reminderResult;
        if (!sender.isDestroyed()) sender.send('reminders:changed');
        const when = new Date(reminder.fecha_hora).toLocaleString('es', {
          weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
        });
        const timeNote = reminderCommand.defaultedTime ? ' (uso las 09:00 porque no indicaste una hora)' : '';
        if (reminderCommand.calendarEvent && reminderResult.googleSynced) {
          response = `Listo, creé el evento “${reminderCommand.title}” en Google Calendar para el ${when}${timeNote}.`;
        } else if (reminderCommand.calendarEvent) {
          const cause = reminderResult.googleConfigured
            ? `Google Calendar no lo confirmó${reminderResult.googleSyncError ? `: ${reminderResult.googleSyncError}` : ''}`
            : 'Google Calendar no está conectado';
          response = `No pude confirmar la creación del evento “${reminderCommand.title}” en Google Calendar: ${cause}. Sí quedó guardado localmente en Eve para el ${when}${timeNote}.`;
        } else {
          response = `Listo, anoté el recordatorio “${reminderCommand.title}” para el ${when}${timeNote}${calendarSyncNote(reminderResult)}.`;
        }
      } catch (err) {
        console.error('[Recordatorios] No se pudo guardar el recordatorio solicitado:', err);
        sendStreamEvent('error', 'No pude guardar el recordatorio. No quedó programado; puedes intentarlo de nuevo.');
        return;
      }
    }
    sendStreamEvent('start');
    sendStreamEvent('token', response);
    sendStreamEvent('done', response);
    return;
  }

  // Ejecutar solicitudes explícitas de creación de tareas localmente para que
  // Eve no confirme una acción que solo generó como texto.
  const taskCommand = parseCreateTaskCommand(message);
  if (taskCommand) {
    let reminderResult = null;
    try {
      if (taskCommand.dueAt) reminderResult = await createReminderRecord(taskCommand.title, taskCommand.dueAt);
      const task = tasks.createTask(taskCommand.title);
      const reminder = reminderResult?.reminder || null;
      if (!sender.isDestroyed()) {
        sender.send('tasks:changed');
        if (reminder) sender.send('reminders:changed');
      }
      const response = reminder
        ? `Listo, anoté “${taskCommand.title}” en Tareas y te aviso el ${new Date(reminder.fecha_hora).toLocaleString('es', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}${calendarSyncNote(reminderResult)}.`
        : `Listo, anoté “${taskCommand.title}” en Tareas.`;
      sendStreamEvent('start');
      sendStreamEvent('token', response);
      sendStreamEvent('done', response);
      return;
    } catch (err) {
      if (reminderResult?.reminder) {
        try { await deleteReminderRecord(reminderResult.reminder.id); }
        catch (rollbackError) { console.error('[Tareas] No pude revertir el recordatorio tras fallar la tarea:', rollbackError); }
      }
      console.error('[Tareas] No se pudo guardar la tarea solicitada desde el chat:', err);
      sendStreamEvent('error', 'No pude guardar la tarea. No quedó anotada; intenta de nuevo desde Tareas.');
      return;
    }
  }

  // Obtener el modelo desde los ajustes
  const model = settings.getSetting('normal_model') || ollama.DEFAULT_MODEL;
  console.log('[Ollama IPC] Modelo:', model);
  
  // Verificar disponibilidad
  const available = await ollama.isAvailable();
  if (!available) {
    console.log('[Ollama IPC] Ollama no disponible');
    sendStreamEvent('error', 'No puedo conectar con mi cerebro, ¿está Ollama encendido?');
    return;
  }

  try {
    let fullResponse = '';
    
    // Notificar al renderer que el stream está listo
    sendStreamEvent('start');
    console.log('[Ollama IPC] Stream iniciado');
    
    // Iterar sobre el stream de tokens
    for await (const token of ollama.chat(message, history, model)) {
      console.log('[Ollama IPC] Token recibido:', token.substring(0, 50));
      sendStreamEvent('token', token);
      fullResponse += token;
    }

    // Enviar señal de fin de stream
    sendStreamEvent('done', fullResponse);
    console.log('[Ollama IPC] Stream terminado, respuesta:', fullResponse.substring(0, 50));
  } catch (err) {
    console.error('[Ollama IPC] Error:', err.message, err.stack);
    sendStreamEvent('error', err.message);
  }
});

app.whenReady().then(() => {
  // Inicializar la base de datos antes de crear la ventana
  db.init();
  createNotch();

  const voiceShortcuts = [
    { accelerator: 'CommandOrControl+Shift+Space', label: process.platform === 'darwin' ? 'Cmd + Shift + Espacio' : 'Ctrl + Shift + Espacio' },
    { accelerator: 'CommandOrControl+Alt+Space', label: process.platform === 'darwin' ? 'Cmd + Alt + Espacio' : 'Ctrl + Alt + Espacio' }
  ];
  for (let index = 0; index < voiceShortcuts.length; index += 1) {
    const shortcut = voiceShortcuts[index];
    if (globalShortcut.register(shortcut.accelerator, () => {
      if (notchWindow && !notchWindow.isDestroyed()) notchWindow.webContents.send('voice:toggle');
    })) {
      voiceShortcutState = { available: true, label: shortcut.label, fallback: index > 0 };
      break;
    }
  }
  if (!voiceShortcutState.available) console.warn('[Voz] No se pudo registrar un atajo global; usa el micrófono del notch.');

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createNotch();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    db.close();
    app.quit();
  }
});

app.on('before-quit', () => {
  globalShortcut.unregisterAll();
  if (reminderScheduler) reminderScheduler.stop();
  focusTimer.dispose();
});
