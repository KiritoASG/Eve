const { getDb } = require('./database');

// Añadir un mensaje a la conversación
function addMessage(rol, contenido) {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO conversacion (rol, contenido, fecha) VALUES (?, ?, CURRENT_TIMESTAMP)
  `);
  const result = stmt.run(rol, contenido);
  return getMessage(result.lastInsertRowid);
}

// Obtener un mensaje por ID
function getMessage(id) {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM conversacion WHERE id = ?
  `).get(id);
}

// Obtener el historial de conversación (últimos N mensajes)
function getHistory(limit = 50) {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM conversacion ORDER BY fecha DESC, id DESC LIMIT ?
  `).all(limit);
}

// Limpiar el historial de conversación
function clearHistory() {
  const db = getDb();
  db.prepare(`
    DELETE FROM conversacion
  `).run();
}

// Contar mensajes por rol
function countByRole() {
  const db = getDb();
  return db.prepare(`
    SELECT rol, COUNT(*) as cantidad FROM conversacion GROUP BY rol
  `).all();
}

module.exports = {
  addMessage,
  getMessage,
  getHistory,
  clearHistory,
  countByRole
};
