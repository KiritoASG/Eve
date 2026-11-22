const { getDb } = require('./database');

// Obtener un ajuste por clave
function getSetting(clave) {
  const db = getDb();
  const row = db.prepare(`
    SELECT valor FROM ajustes WHERE clave = ?
  `).get(clave);
  return row ? row.valor : null;
}

// Establecer un ajuste
function setSetting(clave, valor) {
  const db = getDb();
  db.prepare(`
    INSERT OR REPLACE INTO ajustes (clave, valor) VALUES (?, ?)
  `).run(clave, String(valor));
  return String(valor);
}

// Obtener todos los ajustes
function getAllSettings() {
  const db = getDb();
  const rows = db.prepare(`
    SELECT clave, valor FROM ajustes ORDER BY clave
  `).all();
  
  const settings = {};
  for (const row of rows) {
    settings[row.clave] = row.valor;
  }
  return settings;
}

// Obtener un ajuste como booleano
function getBooleanSetting(clave, defaultValue = false) {
  const valor = getSetting(clave);
  if (valor === null) return defaultValue;
  return valor === 'true';
}

// Obtener un ajuste como número
function getNumberSetting(clave, defaultValue = 0) {
  const valor = getSetting(clave);
  if (valor === null) return defaultValue;
  const num = parseFloat(valor);
  return isNaN(num) ? defaultValue : num;
}

module.exports = {
  getSetting,
  setSetting,
  getAllSettings,
  getBooleanSetting,
  getNumberSetting
};
