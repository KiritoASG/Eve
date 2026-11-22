const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Ruta de la base de datos en la carpeta data/
const dataDir = path.join(__dirname, '..', 'data');
const dbPath = path.join(dataDir, 'eve.db');

// Asegurar que la carpeta data existe
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

let db = null;

function getDb() {
  if (!db) {
    throw new Error('Base de datos no inicializada. Llama a init() primero.');
  }
  return db;
}

function init() {
  db = new Database(dbPath);
  
  // Configurar WAL mode para mejor rendimiento
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  createTables();
  migrateReminderSchema();
  insertDefaultSettings();
  
  console.log('[DB] Base de datos inicializada en:', dbPath);
  return db;
}

function migrateReminderSchema() {
  const columns = db.pragma('table_info(recordatorios)');
  if (!columns.some(column => column.name === 'google_event_id')) {
    db.exec('ALTER TABLE recordatorios ADD COLUMN google_event_id TEXT DEFAULT NULL');
  }
}

function createTables() {
  // Tabla de tareas
  db.exec(`
    CREATE TABLE IF NOT EXISTS tareas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      titulo TEXT NOT NULL,
      notas TEXT,
      estado TEXT NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente', 'en_progreso', 'completada')),
      creada DATETIME DEFAULT CURRENT_TIMESTAMP,
      completada DATETIME
    )
  `);

  // Tabla de recordatorios
  db.exec(`
    CREATE TABLE IF NOT EXISTS recordatorios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      texto TEXT NOT NULL,
      fecha_hora DATETIME NOT NULL,
      recurrencia TEXT DEFAULT NULL,
      disparado BOOLEAN DEFAULT 0
    )
  `);

  // Tabla de hábitos
  db.exec(`
    CREATE TABLE IF NOT EXISTS habitos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      meta_diaria INTEGER DEFAULT 1,
      color TEXT DEFAULT '#00b4d8'
    )
  `);

  // Tabla de registro de hábitos
  db.exec(`
    CREATE TABLE IF NOT EXISTS habito_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      habito_id INTEGER NOT NULL,
      fecha DATE NOT NULL,
      cantidad INTEGER DEFAULT 0,
      FOREIGN KEY (habito_id) REFERENCES habitos(id)
    )
  `);

  // Tabla de ajustes (clave-valor)
  db.exec(`
    CREATE TABLE IF NOT EXISTS ajustes (
      clave TEXT PRIMARY KEY,
      valor TEXT NOT NULL
    )
  `);

  // Tabla de conversación
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversacion (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rol TEXT NOT NULL CHECK(rol IN ('user', 'eve', 'system')),
      contenido TEXT NOT NULL,
      fecha DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function insertDefaultSettings() {
  const defaults = [
    // Modo dinámico
    ['dynamic_mode_enabled', 'true'],
    ['normal_model', 'qwen3.5:9b'],
    ['game_model', 'qwen3.5:4b'],
    ['game_device', 'auto'],
    ['vram_threshold_gb', '2'],
    ['hysteresis_game_seconds', '15'],
    ['hysteresis_normal_seconds', '30'],
    ['voice_notification', 'true'],
    
    // Búsqueda web
    ['web_search_enabled', 'true'],
    ['search_engine', 'duckduckgo'],
    ['search_history_enabled', 'true'],
    ['max_pages_per_search', '3'],
    ['max_page_size_kb', '50'],
    
    // Overlay
    ['overlay_enabled', 'true'],
    ['overlay_position', 'bottom-right'],
    ['overlay_auto_hide_seconds', '10'],
    ['overlay_width', '400'],
    ['overlay_height', '250'],
    ['overlay_voice_enabled', 'true'],
    
    // General
    ['app_language', 'es'],
    ['app_theme', 'dark']
  ];

  const insert = db.prepare(`
    INSERT OR IGNORE INTO ajustes (clave, valor) VALUES (?, ?)
  `);

  const insertMany = db.transaction((rows) => {
    for (const [clave, valor] of rows) {
      insert.run(clave, valor);
    }
  });

  insertMany(defaults);
}

function close() {
  if (db) {
    db.close();
    db = null;
    console.log('[DB] Base de datos cerrada.');
  }
}

module.exports = { init, getDb, close };
