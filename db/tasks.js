const { getDb } = require('./database');

// Crear una tarea
function createTask(titulo, notas = null) {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO tareas (titulo, notas, estado, creada) VALUES (?, ?, 'pendiente', CURRENT_TIMESTAMP)
  `);
  const result = stmt.run(titulo, notas || null);
  return getTask(result.lastInsertRowid);
}

// Obtener todas las tareas (ordenadas por fecha de creación, más recientes primero)
function getTasks() {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM tareas ORDER BY creada DESC
  `).all();
}

// Obtener una tarea por ID
function getTask(id) {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM tareas WHERE id = ?
  `).get(id);
}

// Actualizar una tarea
function updateTask(id, updates) {
  const db = getDb();
  const fields = [];
  const values = [];

  if (updates.titulo !== undefined) {
    fields.push('titulo = ?');
    values.push(updates.titulo);
  }
  if (updates.notas !== undefined) {
    fields.push('notas = ?');
    values.push(updates.notas);
  }
  if (updates.estado !== undefined) {
    fields.push('estado = ?');
    values.push(updates.estado);
  }

  if (fields.length === 0) return getTask(id);

  values.push(id);
  db.prepare(`
    UPDATE tareas SET ${fields.join(', ')} WHERE id = ?
  `).run(...values);

  return getTask(id);
}

// Completar una tarea
function completeTask(id) {
  return updateTask(id, { estado: 'completada', completada: new Date().toISOString() });
}

// Eliminar una tarea
function deleteTask(id) {
  const db = getDb();
  db.prepare(`
    DELETE FROM tareas WHERE id = ?
  `).run(id);
}

// Obtener tareas por estado
function getTasksByEstado(estado) {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM tareas WHERE estado = ? ORDER BY creada DESC
  `).all(estado);
}

// Contar tareas por estado
function countTasksByEstado() {
  const db = getDb();
  return db.prepare(`
    SELECT estado, COUNT(*) as cantidad FROM tareas GROUP BY estado
  `).all();
}

module.exports = {
  createTask,
  getTasks,
  getTask,
  updateTask,
  completeTask,
  deleteTask,
  getTasksByEstado,
  countTasksByEstado
};
