const { getDb } = require('./database');

// Crear un recordatorio
function createReminder(texto, fechaHora, recurrencia = null, googleEventId = null) {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO recordatorios (texto, fecha_hora, recurrencia, disparado, google_event_id) VALUES (?, ?, ?, 0, ?)
  `);
  const result = stmt.run(texto, fechaHora, recurrencia || null, googleEventId || null);
  return getReminder(result.lastInsertRowid);
}

// Obtener todos los recordatorios (ordenados por fecha, más próximos primero)
function getReminders() {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM recordatorios ORDER BY fecha_hora ASC
  `).all();
}

// Obtener un recordatorio por ID
function getReminder(id) {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM recordatorios WHERE id = ?
  `).get(id);
}

// Obtener recordatorios pendientes (no disparados)
function getPendingReminders() {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM recordatorios WHERE disparado = 0 ORDER BY fecha_hora ASC
  `).all();
}

// Obtener recordatorios vencidos (fecha pasada y no disparados)
function getOverdueReminders() {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM recordatorios WHERE disparado = 0 AND datetime(fecha_hora) < CURRENT_TIMESTAMP ORDER BY datetime(fecha_hora) ASC
  `).all();
}

// Actualizar un recordatorio
function updateReminder(id, updates) {
  const db = getDb();
  const fields = [];
  const values = [];

  if (updates.texto !== undefined) {
    fields.push('texto = ?');
    values.push(updates.texto);
  }
  if (updates.fecha_hora !== undefined) {
    fields.push('fecha_hora = ?');
    values.push(updates.fecha_hora);
  }
  if (updates.recurrencia !== undefined) {
    fields.push('recurrencia = ?');
    values.push(updates.recurrencia);
  }
  if (updates.disparado !== undefined) {
    fields.push('disparado = ?');
    values.push(updates.disparado ? 1 : 0);
  }
  if (updates.google_event_id !== undefined) {
    fields.push('google_event_id = ?');
    values.push(updates.google_event_id || null);
  }

  if (fields.length === 0) return getReminder(id);

  values.push(id);
  db.prepare(`
    UPDATE recordatorios SET ${fields.join(', ')} WHERE id = ?
  `).run(...values);

  return getReminder(id);
}

// Marcar un recordatorio como disparado
function markAsFired(id) {
  return updateReminder(id, { disparado: true });
}

// Eliminar un recordatorio
function deleteReminder(id) {
  const db = getDb();
  return db.prepare(`
    DELETE FROM recordatorios WHERE id = ?
  `).run(id);
}

// Eliminar un recordatorio vinculado a un evento de Google Calendar
function deleteReminderByGoogleEventId(googleEventId) {
  const db = getDb();
  const result = db.prepare(`
    DELETE FROM recordatorios WHERE google_event_id = ?
  `).run(googleEventId);
  return result.changes > 0;
}

// Buscar un recordatorio por google_event_id
function getReminderByGoogleEventId(googleEventId) {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM recordatorios WHERE google_event_id = ?
  `).get(googleEventId);
}

module.exports = {
  createReminder,
  getReminders,
  getReminder,
  getPendingReminders,
  getOverdueReminders,
  updateReminder,
  markAsFired,
  deleteReminder,
  deleteReminderByGoogleEventId,
  getReminderByGoogleEventId
};
