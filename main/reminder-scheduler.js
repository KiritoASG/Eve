const DEFAULT_INTERVAL_MS = 15_000;

function nextOccurrence(reminder, now) {
  const recurrence = String(reminder.recurrencia || '').toLowerCase();
  if (!recurrence || recurrence === 'ninguna') return null;

  const next = new Date(reminder.fecha_hora);
  if (Number.isNaN(next.getTime())) return null;

  const allowedDays = recurrence.startsWith('dias:')
    ? recurrence.slice(5).split(',').map(Number).filter(day => day >= 0 && day <= 6)
    : null;

  for (let attempts = 0; attempts < 370; attempts += 1) {
    next.setDate(next.getDate() + 1);
    if (recurrence === 'diario' || recurrence === 'daily') {
      if (next > now) return next.toISOString();
      continue;
    }
    if (recurrence === 'semanal' || recurrence === 'weekly') {
      do {
        next.setDate(next.getDate() + 7);
      } while (next <= now);
      return next.toISOString();
    }
    if (recurrence === 'laborables' && next.getDay() >= 1 && next.getDay() <= 5 && next > now) {
      return next.toISOString();
    }
    if (allowedDays && allowedDays.includes(next.getDay()) && next > now) {
      return next.toISOString();
    }
  }

  return null;
}

function createReminderScheduler({ reminders, onDue, intervalMs = DEFAULT_INTERVAL_MS, now = () => new Date() }) {
  let interval = null;
  let checking = false;

  function checkDue(startup = false) {
    if (checking) return;
    checking = true;

    try {
      const currentTime = now();
      const due = reminders.getPendingReminders()
        .filter(reminder => {
          const time = new Date(reminder.fecha_hora).getTime();
          return Number.isFinite(time) && time <= currentTime.getTime();
        })
        .sort((a, b) => new Date(a.fecha_hora) - new Date(b.fecha_hora));

      if (due.length === 0) return;

      for (const reminder of due) {
        const next = nextOccurrence(reminder, currentTime);
        if (next) {
          reminders.updateReminder(reminder.id, { fecha_hora: next, disparado: false });
        } else {
          reminders.markAsFired(reminder.id);
        }
      }

      onDue(due, { startup });
    } catch (err) {
      console.error('[Recordatorios] Error en el planificador:', err);
    } finally {
      checking = false;
    }
  }

  return {
    start() {
      if (interval) return;
      checkDue(true);
      interval = setInterval(() => checkDue(false), intervalMs);
    },
    stop() {
      if (interval) clearInterval(interval);
      interval = null;
    }
  };
}

module.exports = { createReminderScheduler, nextOccurrence };
