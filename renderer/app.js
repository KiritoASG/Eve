// ============================================
// EVE — Notch + Panel Interactivity
// ============================================

const { ipcRenderer } = require('electron');

document.addEventListener('DOMContentLoaded', () => {
  // Elementos del notch
  const notch = document.getElementById('notch');
  const panel = document.getElementById('panel');
  const closeBtn = document.getElementById('closeBtn');
  const statusText = document.getElementById('statusText');
  const alertBadge = document.getElementById('alertBadge');
  const alertText = document.getElementById('alertText');
  const notchFocusLine = document.getElementById('notchFocusLine');

  // ============================================
  // MOUSE IGNORE — Áreas transparentes dejan pasar clics
  // ============================================
  let mouseInsideUI = false;

  function setMouseEvents(enabled) {
    if (mouseInsideUI === enabled) return;
    mouseInsideUI = enabled;
    ipcRenderer.send('notch:mouseEvents', enabled);
  }

  // Por defecto, ignorar mouse (clicks pasan al escritorio)
  setMouseEvents(false);

  // Cuando el mouse entra al notch, habilitar eventos
  notch.addEventListener('mouseenter', () => {
    setMouseEvents(true);
    registerMascotInteraction();
    if (!isPanelOpen && currentExpression === 'attentive') setMascotExpression('curious', 650);
  });
  notch.addEventListener('mouseleave', (e) => {
    // Si el mouse se movió al panel, no desactivar
    if (panel.contains(e.relatedTarget)) return;
    if (!isPanelOpen) setMouseEvents(false);
  });

  // Cuando el mouse entra al panel, habilitar eventos
  panel.addEventListener('mouseenter', () => setMouseEvents(true));
  panel.addEventListener('mouseleave', (e) => {
    // Si el mouse se movió al notch, no desactivar
    if (notch.contains(e.relatedTarget)) return;
    if (!isPanelOpen) setMouseEvents(false);
  });

  // Si el panel está abierto, mantener mouse events activos
  // (se maneja en openPanel/closePanel abajo)

  // ============================================
  // BASE DE DATOS — Cargar datos al inicio
  // ============================================
  async function loadTasks() {
    try {
      const taskList = document.getElementById('taskList');
      const dashboardTaskCount = document.getElementById('dashboardTaskCount');
      const dashboardTaskDetail = document.getElementById('dashboardTaskDetail');
      
      const allTasks = await ipcRenderer.invoke('tasks:getAll');
      const counts = await ipcRenderer.invoke('tasks:countByEstado');
      
      // Actualizar tarjeta del dashboard
      if (dashboardTaskCount) {
        const pendientes = counts.find(c => c.estado === 'pendiente');
        const count = pendientes ? pendientes.cantidad : 0;
        dashboardTaskCount.textContent = count;
        if (dashboardTaskDetail) {
          dashboardTaskDetail.textContent = count === 0 ? 'Todo al día' : count === 1 ? '1 tarea pendiente' : `${count} tareas pendientes`;
        }
      }

      // Renderizar lista de tareas
      if (!taskList) return;
      taskList.innerHTML = '';
      if (allTasks.length === 0) {
        taskList.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon" aria-hidden="true">—</div>
            <p>No hay tareas aún</p>
            <small>Escribe una tarea nueva arriba</small>
          </div>
        `;
        return;
      }

      allTasks.forEach(task => {
        const item = document.createElement('div');
        item.className = `task-item ${task.estado}`;
        item.innerHTML = `
          <div class="task-check" data-id="${task.id}">
            ${task.estado === 'completada' ? '✓' : ''}
          </div>
          <div class="task-content">
            <div class="task-title">${task.titulo}</div>
            ${task.notas ? `<div class="task-notes">${task.notas}</div>` : ''}
          </div>
          <button class="task-edit" data-id="${task.id}" title="Editar tarea" aria-label="Editar tarea">✎</button>
          <div class="task-delete" data-id="${task.id}">✕</div>
        `;
        taskList.appendChild(item);
      });

      // Event listeners para completar y eliminar
      taskList.querySelectorAll('.task-check').forEach(check => {
        check.addEventListener('click', async () => {
          const id = parseInt(check.getAttribute('data-id'));
          await ipcRenderer.invoke('tasks:complete', id);
          setMascotExpression('celebrating', 1400);
          loadTasks();
        });
      });

      taskList.querySelectorAll('.task-delete').forEach(del => {
        del.addEventListener('click', async () => {
          const id = parseInt(del.getAttribute('data-id'));
          await ipcRenderer.invoke('tasks:delete', id);
          loadTasks();
        });
      });

      taskList.querySelectorAll('.task-edit').forEach(edit => {
        edit.addEventListener('click', async () => {
          const id = Number(edit.getAttribute('data-id'));
          const task = allTasks.find(item => item.id === id);
          if (!task) return;
          const titulo = window.prompt('Editar tarea', task.titulo);
          if (titulo === null || !titulo.trim()) return;
          await ipcRenderer.invoke('tasks:update', { id, updates: { titulo: titulo.trim() } });
          loadTasks();
        });
      });
    } catch (err) {
      console.error('[UI] Error cargando tareas:', err);
    }
  }

  // Cargar tareas al iniciar
  loadTasks();
  ipcRenderer.on('tasks:changed', loadTasks);

  const reminderForm = document.getElementById('reminderForm');
  const reminderTextInput = document.getElementById('reminderText');
  const reminderDateTimeInput = document.getElementById('reminderDateTime');
  const reminderRecurrenceInput = document.getElementById('reminderRecurrence');
  const reminderWeekdays = document.getElementById('reminderWeekdays');
  const reminderList = document.getElementById('reminderList');
  const reminderDetails = document.querySelector('.reminder-details');
  const reminderEditId = document.getElementById('reminderEditId');
  const reminderSubmitBtn = document.getElementById('reminderSubmitBtn');
  const reminderCancelEdit = document.getElementById('reminderCancelEdit');

  function toLocalDateTimeValue(date) {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
  }

  reminderDateTimeInput.min = toLocalDateTimeValue(new Date());
  reminderRecurrenceInput.addEventListener('change', () => {
    reminderWeekdays.hidden = reminderRecurrenceInput.value !== 'dias';
  });

  function reminderDayKey(value) {
    const date = new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function resetReminderEditor() {
    reminderForm.reset();
    reminderEditId.value = '';
    reminderSubmitBtn.textContent = 'Añadir';
    reminderCancelEdit.hidden = true;
    reminderRecurrenceInput.disabled = false;
    reminderWeekdays.hidden = true;
    reminderDateTimeInput.min = toLocalDateTimeValue(new Date());
  }

  function beginReminderEdit(reminder) {
    reminderDetails.open = true;
    reminderEditId.value = String(reminder.id);
    reminderTextInput.value = reminder.texto;
    reminderDateTimeInput.value = toLocalDateTimeValue(new Date(reminder.fecha_hora));
    reminderDateTimeInput.min = toLocalDateTimeValue(new Date());
    const recurrence = String(reminder.recurrencia || '');
    reminderWeekdays.querySelectorAll('input[type="checkbox"]').forEach(input => { input.checked = false; });
    reminderRecurrenceInput.value = recurrence.startsWith('dias:') ? 'dias' : recurrence;
    reminderWeekdays.hidden = reminderRecurrenceInput.value !== 'dias';
    if (recurrence.startsWith('dias:')) {
      const selectedDays = recurrence.slice(5).split(',');
      reminderWeekdays.querySelectorAll('input[type="checkbox"]').forEach(input => {
        input.checked = selectedDays.includes(input.value);
      });
    }
    reminderRecurrenceInput.disabled = Boolean(reminder.google_event_id);
    reminderSubmitBtn.textContent = 'Guardar';
    reminderCancelEdit.hidden = false;
    reminderTextInput.focus();
  }

  reminderCancelEdit.addEventListener('click', resetReminderEditor);

  async function loadReminders({ includeCalendar = false, calendarEvents: suppliedEvents = null, requestedDay = null, requestedRange = null, calendarError: suppliedCalendarError = '' } = {}) {
    try {
      const allReminders = await ipcRenderer.invoke('reminders:getAll');
      const now = Date.now();
      const horizon = now + 60 * 24 * 60 * 60 * 1000;
      let pending = allReminders
        .filter(reminder => !reminder.disparado && new Date(reminder.fecha_hora).getTime() >= now && new Date(reminder.fecha_hora).getTime() <= horizon)
        .sort((a, b) => new Date(a.fecha_hora) - new Date(b.fecha_hora));

      let calendarEvents = [];
      let calendarError = suppliedCalendarError;
      if (includeCalendar) {
        try {
          const result = Array.isArray(suppliedEvents)
            ? { events: suppliedEvents }
            : await ipcRenderer.invoke('calendar:listUpcoming', 60);
          calendarEvents = result.events || [];
        } catch (error) {
          calendarError = error.message;
        }
      }
      if (requestedDay) {
        pending = pending.filter(reminder => reminderDayKey(reminder.fecha_hora) === requestedDay);
        calendarEvents = calendarEvents.filter(item => String(item.start || '').slice(0, 10) === requestedDay);
      }
      if (requestedRange) {
        pending = pending.filter(reminder => {
          const day = reminderDayKey(reminder.fecha_hora);
          return day >= requestedRange.startDay && day <= requestedRange.endDay;
        });
        calendarEvents = calendarEvents.filter(item => {
          const day = String(item.start || '').slice(0, 10);
          return day >= requestedRange.startDay && day <= requestedRange.endDay;
        });
      }

      const linkedEventIds = new Set(pending.map(reminder => reminder.google_event_id).filter(Boolean));
      const localSignatures = new Set(pending.map(reminder => `${reminder.texto.trim().toLocaleLowerCase('es')}|${reminderDayKey(reminder.fecha_hora)}`));
      const combined = [
        ...pending.map(reminder => ({ ...reminder, source: 'eve' })),
        ...calendarEvents
          .filter(item => item.id && !linkedEventIds.has(item.id))
          .filter(item => !localSignatures.has(`${String(item.summary || '').trim().toLocaleLowerCase('es')}|${String(item.start || '').slice(0, 10)}`))
          .map(item => ({
            id: item.id,
            calendarId: item.calendarId,
            texto: item.summary || 'Evento sin título',
            fecha_hora: item.start,
            google_event_id: item.id,
            all_day: item.all_day,
            source: 'google'
          }))
      ].sort((a, b) => new Date(a.fecha_hora) - new Date(b.fecha_hora));

      const nextTime = document.getElementById('dashboardReminderTime');
      const nextDetail = document.getElementById('dashboardReminderDetail');
      const count = document.getElementById('reminderCount');
      if (count) count.textContent = includeCalendar ? combined.length : pending.length;
      if (nextTime && nextDetail) {
        const nextReminder = includeCalendar ? combined[0] : pending[0];
        if (nextReminder) {
          const date = new Date(nextReminder.fecha_hora);
          nextTime.textContent = nextReminder.all_day ? 'Todo el día' : date.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
          nextDetail.textContent = `${nextReminder.texto} · ${date.toLocaleDateString('es', { day: 'numeric', month: 'short' })}`;
        } else {
          nextTime.textContent = '—';
          nextDetail.textContent = 'No hay avisos programados';
        }
      }

      reminderList.replaceChildren();
      if (!combined.length) {
        const empty = document.createElement('p');
        empty.className = 'reminder-empty';
        empty.textContent = calendarError ? `No pude cargar Google Calendar: ${calendarError}` : 'Todavía no hay recordatorios próximos.';
        reminderList.appendChild(empty);
        return;
      }

      if (calendarError) {
        const warning = document.createElement('p');
        warning.className = 'reminder-empty calendar-list-warning';
        warning.textContent = `Google Calendar no respondió: ${calendarError}`;
        reminderList.appendChild(warning);
      }

      combined.slice(0, 16).forEach(reminder => {
        const row = document.createElement('div');
        row.className = `reminder-row ${reminder.source === 'google' ? 'calendar-event-row' : ''}`;

        const details = document.createElement('div');
        details.className = 'reminder-row-details';
        const title = document.createElement('span');
        title.className = 'reminder-row-title';
        title.textContent = reminder.texto;
        const date = document.createElement('span');
        date.className = 'reminder-row-date';
        date.textContent = reminder.all_day
          ? `${new Date(`${String(reminder.fecha_hora).slice(0, 10)}T12:00:00`).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })} · todo el día`
          : new Date(reminder.fecha_hora).toLocaleString('es', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        details.append(title, date);

        const actions = document.createElement('div');
        actions.className = 'reminder-row-actions';
        const source = document.createElement('span');
        source.className = `reminder-source ${reminder.source === 'google' ? 'google' : ''}`;
        source.textContent = reminder.source === 'google' ? 'Calendar' : 'Eve';
        actions.appendChild(source);
        if (reminder.source === 'eve') {
          const edit = document.createElement('button');
          edit.type = 'button';
          edit.className = 'reminder-edit';
          edit.textContent = 'Editar';
          edit.addEventListener('click', () => beginReminderEdit(reminder));
          actions.appendChild(edit);
        }
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'reminder-delete';
        remove.textContent = 'Borrar';
        remove.title = reminder.source === 'google' ? 'Borrar evento de Google Calendar' : 'Borrar recordatorio';
        remove.addEventListener('click', async () => {
          try {
            if (reminder.source === 'google') await ipcRenderer.invoke('calendar:deleteEvent', reminder.google_event_id, reminder.calendarId, reminder.texto, reminder.fecha_hora);
            else await ipcRenderer.invoke('reminders:delete', reminder.id);
            if (reminderEditId.value === String(reminder.id)) resetReminderEditor();
            await loadReminders();
            if (reminderDetails.open) refreshCalendarReminders();
          } catch (err) {
            window.alert(`No pude borrar “${reminder.texto}”: ${err.message}`);
          }
        });
        actions.appendChild(remove);
        row.append(details, actions);
        reminderList.appendChild(row);
      });
    } catch (err) {
      console.error('[UI] Error cargando recordatorios:', err);
    }
  }

  async function refreshCalendarReminders(requestedDay = null) {
    try {
      const result = await ipcRenderer.invoke('calendar:listUpcoming', 60);
      await loadReminders({ includeCalendar: true, calendarEvents: result.events || [], requestedDay });
    } catch (error) {
      console.error('[Calendar] No pude refrescar los eventos:', error);
      await loadReminders({ requestedDay });
    }
  }

  ipcRenderer.on('reminders:changed', () => {
    refreshCalendarReminders();
  });
  document.querySelector('.reminder-details summary').addEventListener('click', () => {
    if (!reminderDetails.open) setTimeout(() => {
      refreshCalendarReminders();
    }, 0);
  });
  ipcRenderer.on('reminders:show', () => {
    openPanel();
    document.querySelector('.nav-item[data-section="inicio"]')?.click();
    reminderDetails.open = true;
    refreshCalendarReminders();
  });
  ipcRenderer.on('calendar:showEvents', (_event, payload) => {
    openPanel();
    document.querySelector('.nav-item[data-section="inicio"]')?.click();
    reminderDetails.open = true;
    loadReminders({ includeCalendar: true, calendarEvents: payload.events || [], requestedDay: payload.requestedDay, requestedRange: payload.requestedRange, calendarError: payload.calendarError || '' });
  });
  ipcRenderer.on('calendar:refresh', () => refreshCalendarReminders());

  reminderForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const texto = reminderTextInput.value.trim();
    const fecha = new Date(reminderDateTimeInput.value);
    if (!texto || Number.isNaN(fecha.getTime()) || fecha.getTime() <= Date.now()) return;

    const recurrence = reminderRecurrenceInput.value === 'dias'
      ? `dias:${Array.from(reminderWeekdays.querySelectorAll('input:checked')).map(input => input.value).join(',')}`
      : reminderRecurrenceInput.value || null;
    if (recurrence === 'dias:') return;

    try {
      const editingId = reminderEditId.value;
      if (editingId) {
        await ipcRenderer.invoke('reminders:update', {
          id: Number(editingId),
          updates: { texto, fecha_hora: fecha.toISOString(), recurrencia: recurrence }
        });
      } else {
        const result = await ipcRenderer.invoke('reminders:create', {
          texto,
          fechaHora: fecha.toISOString(),
          recurrencia: recurrence
        });
        if (result.googleConfigured && !result.googleSynced) {
          const detail = result.googleSyncError
            ? `Google Calendar no pudo recibirlo: ${result.googleSyncError}`
            : 'Las repeticiones todavía no se sincronizan con Google Calendar.';
          window.alert(`El recordatorio se guardó en Eve. ${detail}`);
        }
      }
      resetReminderEditor();
      await loadReminders();
      if (reminderDetails.open) refreshCalendarReminders();
    } catch (err) {
      console.error('[UI] Error guardando recordatorio:', err);
      window.alert(`No pude guardar el recordatorio: ${err.message}`);
    }
  });

  // ============================================
  // CREAR TAREA DESDE INPUT
  // ============================================
  const taskInput = document.getElementById('taskInput');
  const taskAddBtn = document.getElementById('taskAddBtn');

  async function addTaskFromInput() {
    const titulo = taskInput ? taskInput.value.trim() : '';
    if (!titulo) return;

    try {
      await ipcRenderer.invoke('tasks:create', { titulo });
      setMascotExpression('happy', 900);
      if (taskInput) taskInput.value = '';
      loadTasks();
    } catch (err) {
      console.error('[UI] Error creando tarea:', err);
    }
  }

  if (taskAddBtn) {
    taskAddBtn.addEventListener('click', addTaskFromInput);
  }
  if (taskInput) {
    taskInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') addTaskFromInput();
    });
  }

  // Estado del panel
  let isPanelOpen = false;
  let isAlertActive = false;

  // Mapeo de expresiones antiguas (internas de Eve) a expresiones de Eve Eyes.
  const expressionMap = {
    'attentive':    'normal',
    'listening':    'escuchando',
    'happy':        'feliz',
    'celebrating':  'muy-feliz',
    'curious':      'curiosa',
    'thinking':     'pensando',
    'speaking':     'hablando',
    'affectionate': 'feliz',
    'sleeping':     'dormida',
    'alert':        'sorprendida',
    'worried':      'triste'
  };

  const oldExpressionStates = Object.keys(expressionMap);
  let currentExpression = 'attentive';
  let expressionTimeout = null;
  let lastInteractionAt = Date.now();
  let isSpeakingMode = false;  // true mientras .speak(true) está activo

  // Montar instancias de Eve Eyes
  let notchEyes = null;
  let panelEyes = null;
  let sidebarEyes = null;

  function initEveEyes() {
    const notchContainer = document.getElementById('eveNotchEyes');
    if (notchContainer) {
      notchEyes = EveEyes.mount(notchContainer, {
        variant: 'notch',
        expression: 'normal',
        autoBlink: true,
        breathing: false
      });
    }
    const panelContainer = document.getElementById('evePanelEyes');
    if (panelContainer) {
      panelEyes = EveEyes.mount(panelContainer, {
        variant: 'full',
        expression: 'normal',
        autoBlink: true,
        breathing: true
      });
    }
    const sidebarContainer = document.getElementById('eveSidebarEyes');
    if (sidebarContainer) {
      sidebarEyes = EveEyes.mount(sidebarContainer, {
        variant: 'full',
        expression: 'normal',
        autoBlink: true,
        breathing: true
      });
    }
  }

  function setMascotExpression(expression = 'attentive', duration = 0) {
    const nextExpression = oldExpressionStates.includes(expression) ? expression : 'attentive';
    if (expressionTimeout) clearTimeout(expressionTimeout);
    expressionTimeout = null;
    currentExpression = nextExpression;

    const eveName = expressionMap[nextExpression] || 'normal';

    // Si la expresión es "speaking", usar .speak(true) para que recuerde el estado previo.
    if (nextExpression === 'speaking') {
      if (notchEyes) notchEyes.speak(true);
      if (panelEyes) panelEyes.speak(true);
      if (sidebarEyes) sidebarEyes.speak(true);
      isSpeakingMode = true;
    } else if (isSpeakingMode && nextExpression !== 'speaking') {
      // Salir del modo hablando si cambiamos a otra expresión
      if (notchEyes) notchEyes.speak(false);
      if (panelEyes) panelEyes.speak(false);
      if (sidebarEyes) sidebarEyes.speak(false);
      isSpeakingMode = false;
      // Establecer la expresión real
      if (notchEyes) notchEyes.set(eveName);
      if (panelEyes) panelEyes.set(eveName);
      if (sidebarEyes) sidebarEyes.set(eveName);
    } else {
      if (notchEyes) notchEyes.set(eveName);
      if (panelEyes) panelEyes.set(eveName);
      if (sidebarEyes) sidebarEyes.set(eveName);
    }

    if (duration > 0) {
      expressionTimeout = setTimeout(() => {
        if (currentExpression === nextExpression) {
          setMascotExpression(isAlertActive ? 'alert' : 'attentive');
        }
      }, duration);
    }
  }

  function registerMascotInteraction() {
    lastInteractionAt = Date.now();
    if (currentExpression === 'sleeping' && !isAlertActive) setMascotExpression('attentive');
  }

  document.addEventListener('pointerdown', registerMascotInteraction, true);
  document.addEventListener('keydown', registerMascotInteraction);

  // Si Eve queda sin actividad unos minutos, se duerme; cualquier interacción la despierta.
  setInterval(() => {
    if (!isPanelOpen && !isAlertActive && currentExpression === 'attentive' && Date.now() - lastInteractionAt >= 5 * 60 * 1000) {
      setMascotExpression('sleeping');
    }
  }, 15000);

  // Inicializar Eve Eyes cuando el DOM esté listo
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEveEyes);
  } else {
    initEveEyes();
  }
  let alertTimer = null;

  // ============================================
  // SALUDO SEGÚN HORA
  // ============================================
  function updateGreeting() {
    const hour = new Date().getHours();
    const title = document.querySelector('.dashboard-title');
    if (!title) return;

    if (hour >= 6 && hour < 12) {
      title.textContent = 'Buenos días';
    } else if (hour >= 12 && hour < 18) {
      title.textContent = 'Buenas tardes';
    } else if (hour >= 18 && hour < 23) {
      title.textContent = 'Buenas noches';
    } else {
      title.textContent = '¿Aún despierto?';
    }
  }
  updateGreeting();

  // El proceso principal es la fuente única del tiempo; el panel y el notch reciben el mismo estado.
  const focusTimer = document.getElementById('focusTimer');
  const focusRing = document.getElementById('focusRing');
  const focusModeLabel = document.getElementById('focusModeLabel');
  const focusTimerCaption = document.getElementById('focusTimerCaption');
  const focusStartBtn = document.getElementById('focusStartBtn');
  const focusResetBtn = document.getElementById('focusResetBtn');
  const focusLayout = document.getElementById('focusLayout');
  const focusSetupStartBtn = document.getElementById('focusSetupStartBtn');
  const focusIntentionInput = document.getElementById('focusIntention');
  const focusPresets = document.querySelectorAll('.focus-preset');
  const focusSessionsLabel = document.getElementById('focusSessions');
  const focusRhythm = document.getElementById('focusRhythm');
  let focusWorkMinutes = 25;
  let focusBreakMinutes = 5;
  let focusState = { workMinutes: 25, breakMinutes: 5, phase: 'work', remainingSeconds: 1500, totalSeconds: 1500, running: false, sessionStarted: false, completed: 0, intention: '' };

  function renderFocusTimer(state = focusState) {
    if (!state) return;
    focusState = state;
    focusWorkMinutes = Number(state.workMinutes) || 25;
    focusBreakMinutes = Number(state.breakMinutes) || 5;
    const minutes = Math.floor(state.remainingSeconds / 60).toString().padStart(2, '0');
    const seconds = (state.remainingSeconds % 60).toString().padStart(2, '0');
    focusTimer.textContent = `${minutes}:${seconds}`;
    focusModeLabel.textContent = state.justFinishedPhase ? 'COMPLETADO' : state.phase === 'work' ? 'ENFOQUE' : 'DESCANSO';
    focusTimerCaption.textContent = state.justFinishedPhase ? 'Buen trabajo' : state.intention || (state.phase === 'work' ? 'Un bloque para ti' : 'Respira un momento');
    const totalSeconds = Math.max(1, Number(state.totalSeconds) || 1);
    focusRing.style.setProperty('--timer-progress', `${((totalSeconds - state.remainingSeconds) / totalSeconds) * 360}deg`);
    const focusProgress = Math.max(0, Math.min(100, (state.remainingSeconds / totalSeconds) * 100));
    notch.classList.toggle('focus-active', Boolean(state.sessionStarted));
    notch.classList.toggle('focus-running', Boolean(state.sessionStarted && state.running));
    notch.dataset.focusPhase = state.phase || 'work';
    if (notchFocusLine) notchFocusLine.style.strokeDashoffset = String(100 - focusProgress);
    document.body.classList.toggle('focus-break', state.phase === 'break');
    document.body.classList.toggle('focus-running', Boolean(state.running));
    document.body.classList.toggle('focus-session-active', Boolean(state.sessionStarted));
    focusLayout.classList.toggle('session-active', Boolean(state.sessionStarted));
    focusStartBtn.textContent = state.running ? 'Pausar' : state.sessionStarted ? (state.phase === 'break' ? 'Comenzar descanso' : 'Reanudar') : 'Empezar';
    focusStartBtn.disabled = Boolean(state.justFinishedPhase);
    focusSessionsLabel.textContent = state.completed || 0;
    if (focusIntentionInput && document.activeElement !== focusIntentionInput && focusIntentionInput.value !== (state.intention || '')) {
      focusIntentionInput.value = state.intention || '';
    }
    focusPresets.forEach(preset => preset.classList.toggle('active', Number(preset.dataset.focusMinutes) === focusWorkMinutes));
    focusRhythm.innerHTML = `${focusWorkMinutes} <small>min</small> <i>·</i> ${focusBreakMinutes} <small>min</small>`;
    if (state.justFinishedPhase) statusText.textContent = `${state.justFinishedPhase === 'work' ? 'Foco' : 'Descanso'} 00:00`;
    else if (state.sessionStarted) statusText.textContent = `${state.running ? (state.phase === 'work' ? 'Foco' : 'Descanso') : 'Pausa'} ${minutes}:${seconds}`;
    else if (/^(?:Foco|Enfoque|Descanso|Pausa) \d{2}:\d{2}$/.test(statusText.textContent)) statusText.textContent = 'Lista';
  }

  focusStartBtn.addEventListener('click', () => {
    ipcRenderer.invoke('focus:toggle', { minutes: focusWorkMinutes, breakMinutes: focusBreakMinutes, intention: focusIntentionInput?.value || '' })
      .catch(error => window.alert(`No pude iniciar el enfoque: ${error.message}`));
  });
  focusSetupStartBtn.addEventListener('click', () => focusStartBtn.click());
  focusResetBtn.addEventListener('click', () => ipcRenderer.invoke('focus:reset'));
  ipcRenderer.on('focus:state', (_event, state) => renderFocusTimer(state));
  ipcRenderer.on('focus:phase-ended', (_event, { finishedPhase }) => {
    const message = finishedPhase === 'work'
      ? `Bloque completado. Empieza tu descanso de ${focusState.breakMinutes} minutos.`
      : 'Descanso terminado. Cuando quieras, empezamos otro bloque.';
    triggerAlert(message, 7000);
    notch.classList.remove('focus-complete');
    void notch.offsetWidth;
    notch.classList.add('focus-complete');
    setTimeout(() => notch.classList.remove('focus-complete'), 1500);
    setMascotExpression(finishedPhase === 'work' ? 'celebrating' : 'happy', 2200);
  });
  ipcRenderer.invoke('focus:getState').then(renderFocusTimer).catch(error => console.error('[Enfoque] No pude recuperar el temporizador:', error));

  focusPresets.forEach(preset => {
    preset.addEventListener('click', () => {
      if (focusState.running || focusState.sessionStarted) return;
      focusWorkMinutes = Number(preset.dataset.focusMinutes);
      focusBreakMinutes = focusWorkMinutes === 50 ? 10 : 5;
      focusPresets.forEach(option => option.classList.toggle('active', option === preset));
      focusRhythm.innerHTML = `${focusWorkMinutes} <small>min</small> <i>·</i> ${focusBreakMinutes} <small>min</small>`;
    });
  });

  renderFocusTimer();

  // ============================================
  // ABRIR / CERRAR PANEL
  // ============================================
  function openPanel() {
    isPanelOpen = true;
    const reminderDetails = document.querySelector('.reminder-details');
    if (reminderDetails) reminderDetails.open = false;
    registerMascotInteraction();
    panel.classList.add('open');
    notch.classList.add('expanded');
    document.body.classList.add('panel-open');
    statusText.textContent = 'Activo';
    // Habilitar mouse events para el panel
    setMouseEvents(true);
    // Desactivar alerta al abrir el panel
    if (isAlertActive) {
      clearAlert();
    }
    setMascotExpression('curious', 1100);
  }

  function closePanel() {
    if (voiceActive) stopVoiceCapture(true);
    isPanelOpen = false;
    panel.classList.remove('open');
    notch.classList.remove('expanded');
    document.body.classList.remove('panel-open');
    setMascotExpression(isAlertActive ? 'alert' : 'attentive');
    const transientNotchStatus = ['Anotado', 'A enfocarse', 'Eve respondió'];
    if (!isAlertActive && !transientNotchStatus.includes(statusText.textContent)) {
      statusText.textContent = 'Lista';
    }
    // Deshabilitar mouse events al cerrar (clicks pasan al escritorio)
    setMouseEvents(false);
  }

  // Los controles internos no deben activar el interruptor del notch.
  panel.addEventListener('click', (event) => event.stopPropagation());

  panel.addEventListener('pointermove', (event) => {
    if (!isPanelOpen) return;
    registerMascotInteraction();
  });

  // El notch funciona como interruptor del panel.
  notch.addEventListener('click', (e) => {
    if (isPanelOpen) {
      closePanel();
    } else {
      openPanel();
    }
  });

  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closePanel();
  });

  // Cerrar al pulsar fuera de la tarjeta o al cambiar a otra ventana/aplicación.
  document.addEventListener('pointerdown', (event) => {
    if (!isPanelOpen || panel.contains(event.target) || notch.contains(event.target)) return;
    closePanel();
  });
  ipcRenderer.on('panel:blur', () => {
    if (isPanelOpen) closePanel();
  });

  // ============================================
  // ALERTA — Estado de recordatorio
  // ============================================
  function triggerAlert(message, duration) {
    isAlertActive = true;
    notch.classList.add('alert');
    setMascotExpression('alert');
    statusText.textContent = '¡Atención!';
    if (message) {
      alertText.textContent = message;
    } else {
      alertText.textContent = 'Recordatorio';
    }

    // Auto-clear después del tiempo especificado (por defecto 30s)
    const dur = duration || 30000;
    if (alertTimer) clearTimeout(alertTimer);
    alertTimer = setTimeout(() => {
      clearAlert();
    }, dur);
  }

  function clearAlert() {
    isAlertActive = false;
    notch.classList.remove('alert');
    if (currentExpression === 'alert') setMascotExpression('attentive');
    if (!isPanelOpen) {
      statusText.textContent = 'Lista';
    }
    if (alertTimer) {
      clearTimeout(alertTimer);
      alertTimer = null;
    }
    if (focusState?.sessionStarted) renderFocusTimer(focusState);
  }

  // Exponer las funciones de alerta globalmente para que el planificador las use
  window.eveAlert = {
    trigger: triggerAlert,
    clear: clearAlert
  };

  ipcRenderer.on('reminders:due', (_event, { items }) => {
    if (!Array.isArray(items) || items.length === 0) return;
    const message = items.length === 1
      ? items[0].texto
      : `${items.length} avisos pendientes`;
    triggerAlert(message, 60000);
    loadReminders();
  });

  // ============================================
  // NAVEGACIÓN ENTRE SECCIONES
  // ============================================
  const navItems = document.querySelectorAll('.nav-item');
  const sections = document.querySelectorAll('.section');

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const sectionId = item.getAttribute('data-section');

      navItems.forEach(nav => nav.classList.remove('active'));
      sections.forEach(section => section.classList.remove('active'));

      item.classList.add('active');
      const targetSection = document.getElementById(sectionId);
      if (targetSection) {
        targetSection.classList.add('active');
      }

      // Recargar tareas al navegar a esa sección
      if (sectionId === 'tareas') {
        loadTasks();
      }

      // Cambiar estado de la mascota
      setMascotExpression('happy', 850);
    });
  });

  // ============================================
  // CHAT
  // ============================================
  const chatInput = document.getElementById('chatInput');
  const sendButton = document.getElementById('sendButton');
  const chatMessages = document.getElementById('chatMessages');
  const homeReply = document.getElementById('homeReply');
  const homeReplyText = document.getElementById('homeReplyText');
  const homeReplyToggle = document.getElementById('homeReplyToggle');
  homeReplyToggle?.addEventListener('click', () => {
    const expanded = homeReply.classList.toggle('expanded');
    homeReplyToggle.setAttribute('aria-expanded', String(expanded));
    homeReplyToggle.title = expanded ? 'Contraer la respuesta' : 'Leer la respuesta completa';
    homeReplyToggle.setAttribute('aria-label', homeReplyToggle.title);
  });

  const activeStreams = new Map();
  let lastMessageWasAffectionate = false;

  function cleanReplyText(value) {
    return String(value || '').replace(/[*_`#>~|]+/g, '').replace(/\s+/g, ' ').trim();
  }

  chatInput.addEventListener('focus', () => {
    registerMascotInteraction();
    if (activeStreams.size === 0) setMascotExpression('listening');
  });
  chatInput.addEventListener('blur', () => {
    if (currentExpression === 'listening') setMascotExpression('attentive');
  });

  ipcRenderer.on('ollama:stream', (_event, payload) => {
    if (!payload || typeof payload.requestId !== 'string') return;
    const stream = activeStreams.get(payload.requestId);
    if (!stream) return;

    if (payload.type === 'start') {
      stream.bubble.textContent = '';
    } else if (payload.type === 'token') {
      if (!stream.text) setMascotExpression('speaking');
      stream.text += payload.data || '';
      stream.bubble.textContent = stream.text;
      if (homeReplyText) homeReplyText.textContent = cleanReplyText(stream.text);
      chatMessages.scrollTop = chatMessages.scrollHeight;
    } else if (payload.type === 'done') {
      const response = payload.data || stream.text;
      if (!response.trim()) {
        stream.bubble.textContent = 'Ollama terminó sin devolver texto. Prueba enviar el mensaje otra vez.';
        finishStream(payload.requestId, false);
        return;
      }
      ipcRenderer.invoke('conversation:add', { rol: 'eve', contenido: response })
        .catch(err => console.error('[UI] Error guardando respuesta:', err));
      finishStream(payload.requestId, true, response);
      if (stream.speakResponse) speakReply(response);
    } else if (payload.type === 'error') {
      stream.bubble.textContent = payload.data || 'No puedo conectar con mi cerebro, ¿está Ollama encendido?';
      if (homeReplyText) homeReplyText.textContent = stream.bubble.textContent;
      finishStream(payload.requestId, false, stream.bubble.textContent);
    }
  });

  function finishStream(requestId, success, response = '') {
    const stream = activeStreams.get(requestId);
    if (!stream) return;
    clearTimeout(stream.timeout);
    activeStreams.delete(requestId);

    if (success) {
      setMascotExpression(lastMessageWasAffectionate ? 'affectionate' : 'happy', lastMessageWasAffectionate ? 1800 : 1500);
      if (homeReplyText && response) homeReplyText.textContent = cleanReplyText(response);
      const normalized = response.toLocaleLowerCase('es');
      const briefStatus = /anoté|anotado|guardé|creé|registré/.test(normalized)
        ? 'Anotado'
        : /enfo|pomodoro|concentr/.test(normalized) ? 'A enfocarse' : 'Eve respondió';
      statusText.textContent = briefStatus;
      setTimeout(() => {
        if (activeStreams.size === 0 && !voiceActive && statusText.textContent === briefStatus) statusText.textContent = 'Lista';
      }, 2600);
    } else {
      setMascotExpression('worried', 1800);
      statusText.textContent = 'Error';
      setTimeout(() => {
        if (activeStreams.size === 0) statusText.textContent = 'Lista';
      }, 3000);
    }
  }

  async function sendMessage(readAloud = false) {
    const message = chatInput.value.trim();
    if (!message) return;

    addMessage(message, 'user');
    chatInput.value = '';
    const reminderDetails = document.querySelector('.reminder-details');
    if (reminderDetails) reminderDetails.open = false;
    lastMessageWasAffectionate = /\b(gracias|te quiero|te adoro|sos genial|eres genial|me caes bien)\b/i.test(message);
    if (homeReply) {
      homeReply.hidden = false;
      homeReply.classList.remove('expanded');
    }
    homeReplyToggle?.setAttribute('aria-expanded', 'false');
    if (homeReplyToggle) {
      homeReplyToggle.title = 'Leer la respuesta completa';
      homeReplyToggle.setAttribute('aria-label', homeReplyToggle.title);
    }
    if (homeReplyText) homeReplyText.textContent = 'Eve está pensando…';

    // Guardar mensaje del usuario en la base de datos
    try {
      await ipcRenderer.invoke('conversation:add', { rol: 'user', contenido: message });
    } catch (err) {
      console.error('[UI] Error guardando mensaje:', err);
    }

    // Estado "pensando"
    setMascotExpression('thinking');
    statusText.textContent = 'Pensando...';

    // Obtener historial de conversación para contexto
    let history = [];
    try {
      const historyRaw = await ipcRenderer.invoke('conversation:getHistory', 20);
      // Invertir porque getHistory devuelve DESC, necesitamos ASC para Ollama
      history = historyRaw.reverse().map(msg => ({
        role: msg.rol,
        content: msg.contenido
      }));
    } catch (err) {
      console.error('[UI] Error cargando historial:', err);
    }

    // Crear burbuja vacía para streaming
    const streamMsgDiv = document.createElement('div');
    streamMsgDiv.className = 'message eve';

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = 'e';

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';

    const p = document.createElement('p');
    p.textContent = '...'; // Indicador de carga

    const time = document.createElement('span');
    time.className = 'message-time';
    const now = new Date();
    time.textContent = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    bubble.appendChild(p);
    bubble.appendChild(time);
    streamMsgDiv.appendChild(avatar);
    streamMsgDiv.appendChild(bubble);
    chatMessages.appendChild(streamMsgDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;

    const requestId = globalThis.crypto?.randomUUID?.()
      || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const stream = { bubble: p, text: '', timeout: null, speakResponse: readAloud };
    activeStreams.set(requestId, stream);

    // Enviar mensaje a Ollama (usar send en lugar de invoke para streaming)
    console.log('[Chat] Enviando mensaje a Ollama:', message);
    ipcRenderer.send('ollama:chat', { requestId, message, history });

    // Timeout de seguridad: si no llega nada en 30s, mostrar error
    stream.timeout = setTimeout(() => {
      if (activeStreams.has(requestId)) {
        console.log('[Chat] Timeout: no llegó respuesta en 30s');
        stream.bubble.textContent = 'La respuesta está tardando demasiado. Probá de nuevo en un momento.';
        if (homeReplyText) homeReplyText.textContent = stream.bubble.textContent;
        finishStream(requestId, false);
      }
    }, 30000);
  }

  function addMessage(text, sender) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}`;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = sender === 'eve' ? 'e' : 'tú';

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';

    const p = document.createElement('p');
    p.textContent = text;

    const time = document.createElement('span');
    time.className = 'message-time';
    const now = new Date();
    time.textContent = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    bubble.appendChild(p);
    bubble.appendChild(time);
    messageDiv.appendChild(avatar);
    messageDiv.appendChild(bubble);

    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  async function restoreConversation() {
    try {
      const history = await ipcRenderer.invoke('conversation:getHistory', 24);
      if (!history.length) return;

      chatMessages.replaceChildren();
      history.reverse().forEach(message => {
        addMessage(message.contenido, message.rol === 'eve' ? 'eve' : 'user');
      });

      const latestReply = [...history].reverse().find(message => message.rol === 'eve');
      if (latestReply && homeReply && homeReplyText) {
        homeReplyText.textContent = cleanReplyText(latestReply.contenido);
        homeReply.hidden = false;
      }
    } catch (err) {
      console.error('[Chat] No pude recuperar la conversación:', err);
    }
  }

  restoreConversation();

  sendButton.addEventListener('click', sendMessage);
  chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
  });

  // ============================================
  // INPUT RÁPIDO (Inicio)
  // ============================================
  const quickInput = document.getElementById('quickInput');
  const quickSendBtn = document.getElementById('quickSendBtn');

  function sendQuickMessage(readAloud = false) {
    const message = quickInput.value.trim();
    if (!message) return;
    chatInput.value = message;
    sendMessage(readAloud);
    quickInput.value = '';
  }

  quickSendBtn.addEventListener('click', sendQuickMessage);
  quickInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendQuickMessage();
  });

  // ============================================
  // ATAJO RÁPIDOS (Inicio)
  // ============================================
  const shortcutBtns = document.querySelectorAll('.shortcut-btn');
  shortcutBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const quickText = btn.getAttribute('data-quick');
      quickInput.value = quickText || '';
      sendQuickMessage();
    });
  });

  // Voz local con el puente de Jarvis: captura WAV, Whisper transcribe y Voice Studio responde.
  const voiceBtn = document.getElementById('voiceBtn');
  const notchVoiceBtn = document.getElementById('notchVoiceBtn');
  const voiceStopBtn = document.getElementById('voiceStopBtn');
  const voiceStatus = document.getElementById('voiceStatus');
  const voiceStatusText = document.getElementById('voiceStatusText');
  const voiceHint = document.getElementById('voiceHint');
  const notchVoiceWave = document.getElementById('notchVoiceWave');
  let defaultVoiceHint = voiceHint?.textContent || '';
  let transcriptHintTimeout = null;
  let voiceActive = false;
  let voiceFinalizing = false;
  let captureStream = null;
  let captureContext = null;
  let captureSource = null;
  let captureProcessor = null;
  let captureMute = null;
  let captureChunks = [];
  let captureStartedAt = 0;
  let lastVoiceAt = 0;
  let heardSpeech = false;
  let currentVoiceAudio = null;

  function setVoiceActive(active, text = 'Escuchando') {
    voiceActive = active;
    voiceStatus.hidden = !active;
    voiceStatus.classList.toggle('processing', false);
    voiceBtn.classList.toggle('is-listening', active);
    notchVoiceBtn.classList.toggle('is-listening', active);
    voiceBtn.setAttribute('aria-pressed', String(active));
    notch.classList.toggle('voice-listening', active);
    notchVoiceWave.hidden = !active;
    if (active) {
      voiceStatusText.textContent = text;
      setMascotExpression('listening');
      statusText.textContent = 'Escuchando';
    } else {
      if (currentExpression === 'listening') setMascotExpression('attentive');
      if (statusText.textContent === 'Escuchando') statusText.textContent = 'Lista';
    }
  }

  function showVoiceMessage(message, duration = 4200) {
    voiceStatus.hidden = false;
    voiceStatus.classList.add('processing');
    voiceStatusText.textContent = message;
    voiceStopBtn.hidden = true;
    setTimeout(() => {
      if (!voiceActive && !voiceFinalizing) voiceStatus.hidden = true;
    }, duration);
  }

  function encodeWav(chunks, sourceRate) {
    const inputLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const input = new Float32Array(inputLength);
    let offset = 0;
    chunks.forEach(chunk => { input.set(chunk, offset); offset += chunk.length; });

    const sampleRate = 16000;
    const outputLength = Math.max(1, Math.floor(input.length * sampleRate / sourceRate));
    const buffer = new ArrayBuffer(44 + outputLength * 2);
    const view = new DataView(buffer);
    const writeText = (position, value) => {
      for (let index = 0; index < value.length; index += 1) view.setUint8(position + index, value.charCodeAt(index));
    };
    writeText(0, 'RIFF');
    view.setUint32(4, 36 + outputLength * 2, true);
    writeText(8, 'WAVE');
    writeText(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeText(36, 'data');
    view.setUint32(40, outputLength * 2, true);

    for (let index = 0; index < outputLength; index += 1) {
      const position = index * sourceRate / sampleRate;
      const left = Math.floor(position);
      const fraction = position - left;
      const first = input[Math.min(left, input.length - 1)] || 0;
      const second = input[Math.min(left + 1, input.length - 1)] || 0;
      const sample = Math.max(-1, Math.min(1, first + (second - first) * fraction));
      view.setInt16(44 + index * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    }
    return new Uint8Array(buffer);
  }

  async function submitVoiceRecording(chunks, sampleRate) {
    if (!chunks.length || !heardSpeech) {
      voiceFinalizing = false;
      statusText.textContent = 'Lista';
      showVoiceMessage('No te escuché; inténtalo otra vez');
      return;
    }

    voiceStatus.hidden = false;
    voiceStatus.classList.add('processing');
    voiceStopBtn.hidden = true;
    voiceStatusText.textContent = 'Entendiendo…';
    statusText.textContent = 'Entendiendo';
    let transcriptionTimeout;
    try {
      const wav = encodeWav(chunks, sampleRate);
      const result = await Promise.race([
        ipcRenderer.invoke('voice:hear', wav),
        new Promise((_, reject) => {
          transcriptionTimeout = setTimeout(() => reject(new Error('La transcripción tardó demasiado. Comprueba que Jarvis y el modelo de voz estén activos.')), 65000);
        })
      ]);
      const transcript = String(result?.text || '').trim();
      if (!transcript) {
        statusText.textContent = 'Lista';
        showVoiceMessage('No entendí lo que dijiste');
        return;
      }
      voiceStatusText.textContent = `Te escuché: ${transcript}`;
      if (voiceHint) {
        clearTimeout(transcriptHintTimeout);
        voiceHint.textContent = `Te escuché: “${transcript}”`;
        voiceHint.title = transcript;
        voiceHint.classList.add('transcript-visible');
        transcriptHintTimeout = setTimeout(() => {
          if (voiceHint.classList.contains('transcript-visible')) {
            voiceHint.textContent = defaultVoiceHint;
            voiceHint.title = '';
            voiceHint.classList.remove('transcript-visible');
          }
        }, 25000);
      }
      quickInput.value = transcript;
      voiceFinalizing = false;
      voiceStatus.hidden = true;
      sendQuickMessage(true);
    } catch (err) {
      console.error('[Voz] Falló la transcripción local:', err);
      statusText.textContent = 'Voz no lista';
      showVoiceMessage(err.message || 'No pude conectar con el oído local de Jarvis', 12000);
    } finally {
      clearTimeout(transcriptionTimeout);
      voiceFinalizing = false;
    }
  }

  function stopVoiceCapture(transcribe = true) {
    if (!voiceActive || voiceFinalizing) return;
    voiceFinalizing = true;
    const chunks = captureChunks;
    const sampleRate = captureContext?.sampleRate || 48000;
    setVoiceActive(false);
    voiceStopBtn.hidden = false;
    if (captureProcessor) captureProcessor.onaudioprocess = null;
    try { captureSource?.disconnect(); } catch (_) {}
    try { captureProcessor?.disconnect(); } catch (_) {}
    try { captureMute?.disconnect(); } catch (_) {}
    captureStream?.getTracks().forEach(track => track.stop());
    if (captureContext && captureContext.state !== 'closed') captureContext.close().catch(() => {});
    captureStream = captureContext = captureSource = captureProcessor = captureMute = null;
    captureChunks = [];

    if (!transcribe) {
      voiceFinalizing = false;
      return;
    }
    submitVoiceRecording(chunks, sampleRate);
  }

  async function startVoiceInput() {
    if (voiceActive) {
      stopVoiceCapture(true);
      return;
    }
    if (voiceFinalizing) return;

    try {
      setVoiceActive(true);
      voiceStopBtn.hidden = false;
      heardSpeech = false;
      captureChunks = [];
      captureContext = new AudioContext();
      await captureContext.resume();
      captureStream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      if (!voiceActive) {
        captureStream.getTracks().forEach(track => track.stop());
        captureStream = null;
        if (captureContext.state !== 'closed') captureContext.close().catch(() => {});
        captureContext = null;
        voiceFinalizing = false;
        return;
      }
      await captureContext.resume();
      captureStartedAt = Date.now();
      lastVoiceAt = captureStartedAt;
      captureSource = captureContext.createMediaStreamSource(captureStream);
      captureProcessor = captureContext.createScriptProcessor(4096, 1, 1);
      captureMute = captureContext.createGain();
      captureMute.gain.value = 0;
      captureProcessor.onaudioprocess = event => {
        if (!voiceActive) return;
        const input = event.inputBuffer.getChannelData(0);
        captureChunks.push(new Float32Array(input));
        let energy = 0;
        for (let index = 0; index < input.length; index += 1) energy += input[index] * input[index];
        const level = Math.sqrt(energy / input.length);
        const now = Date.now();
        if (level > 0.006) {
          heardSpeech = true;
          lastVoiceAt = now;
        }
        if ((heardSpeech && now - lastVoiceAt > 1800 && now - captureStartedAt > 900) || now - captureStartedAt > 25000) {
          stopVoiceCapture(true);
        } else if (!heardSpeech && now - captureStartedAt > 8000) {
          stopVoiceCapture(true);
        }
      };
      captureSource.connect(captureProcessor);
      captureProcessor.connect(captureMute);
      captureMute.connect(captureContext.destination);
    } catch (err) {
      console.error('[Voz] No se pudo iniciar la captura:', err);
      captureStream?.getTracks().forEach(track => track.stop());
      if (captureContext && captureContext.state !== 'closed') captureContext.close().catch(() => {});
      captureStream = captureContext = captureSource = captureProcessor = captureMute = null;
      setVoiceActive(false);
      voiceFinalizing = false;
      showVoiceMessage(err.name === 'NotAllowedError'
        ? 'Permite el acceso al micrófono para hablar con Eve'
        : 'No pude iniciar el micrófono');
    }
  }

  async function speakReply(text) {
    const clean = String(text || '').replace(/https?:\/\/\S+/g, '').replace(/[*_`#>~|]+/g, '').replace(/\s+/g, ' ').trim();
    const sentences = clean.match(/[^.!?]+[.!?]?/g) || [clean];
    const chunks = [];
    let current = '';
    sentences.forEach(sentence => {
      const value = sentence.trim();
      if (!value) return;
      if (current && current.length + value.length + 1 > 420) {
        chunks.push(current);
        current = '';
      }
      current = `${current} ${value}`.trim();
    });
    if (current) chunks.push(current);

    try {
      for (const chunk of chunks) {
        const result = await ipcRenderer.invoke('voice:speak', chunk);
        const raw = atob(result.audio);
        const bytes = new Uint8Array(raw.length);
        for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
        const url = URL.createObjectURL(new Blob([bytes], { type: result.contentType || 'audio/wav' }));
        currentVoiceAudio = new Audio(url);
        statusText.textContent = 'Hablando';
        notch.classList.add('voice-speaking');
        notchVoiceWave.hidden = false;
        setMascotExpression('speaking');
        await new Promise((resolve, reject) => {
          currentVoiceAudio.onended = resolve;
          currentVoiceAudio.onerror = () => reject(new Error('No pude reproducir la respuesta de voz.'));
          currentVoiceAudio.play().catch(reject);
        });
        URL.revokeObjectURL(url);
        currentVoiceAudio = null;
      }
      notch.classList.remove('voice-speaking');
      notchVoiceWave.hidden = true;
      statusText.textContent = 'Listo';
      setMascotExpression('happy', 1000);
    } catch (err) {
      console.error('[Voz] Falló Voice Studio:', err);
      notch.classList.remove('voice-speaking');
      notchVoiceWave.hidden = true;
      statusText.textContent = 'Voz no lista';
      setTimeout(() => { if (statusText.textContent === 'Voz no lista') statusText.textContent = 'Listo'; }, 3500);
    }
  }

  voiceBtn.addEventListener('click', startVoiceInput);
  notchVoiceBtn.addEventListener('click', event => {
    event.stopPropagation();
    startVoiceInput();
  });
  voiceStopBtn.addEventListener('click', () => stopVoiceCapture(true));
  ipcRenderer.on('voice:shortcut-status', (_event, shortcut) => {
    if (!voiceHint) return;
    defaultVoiceHint = shortcut?.available && shortcut.fallback
      ? `${shortcut.label} · Ctrl + Shift + Espacio está ocupado; micrófono del notch · eventos de esta semana o de este mes`
      : shortcut?.available
        ? `${shortcut.label} o micrófono del notch · prueba: eventos de esta semana o de este mes`
      : 'Micrófono de la isla para hablar · puedes preguntar por eventos de esta semana o de este mes';
    if (!voiceHint.classList.contains('transcript-visible')) voiceHint.textContent = defaultVoiceHint;
  });
  ipcRenderer.on('voice:toggle', () => {
    if (voiceActive) stopVoiceCapture(true);
    else startVoiceInput();
  });

  // ============================================
  // OJOS SIGUEN EL CURSOR (en el panel)
  // ============================================
  const pupils = document.querySelectorAll('.pupil');
  panel.addEventListener('mousemove', (e) => {
    if (!isPanelOpen) return;
    const rect = panel.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;

    pupils.forEach(pupil => {
      pupil.style.transform = `translate(${x * 3}px, ${y * 3}px)`;
    });
  });

});
