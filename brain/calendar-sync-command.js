function parseCalendarSyncCommand(message, calendarContext = false) {
  const value = String(message || '').trim();
  const normalized = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const mentionsCalendar = calendarContext || /\b(?:google\s+calendar|calendar|calendario)\b/i.test(value);
  const refersToPreviousAction = /\b(?:tambien|ademas)\b/i.test(normalized)
    && /\b(?:lo|la|eso|ese|esa|mismo|misma|alli|ahi|crealo|crearlo|crearla|anadelo|agregalo|metelo|ponlo|guardalo|pasalo)\b/i.test(normalized);
  const syncAction = /\b(?:crear|crea(?:lo|me)?|anadir|anade(?:lo|me)?|agregar|agrega(?:lo|me)?|guardar|guarda(?:lo|me)?|meter|mete(?:lo)?|pasar|pasa(?:lo)?|sincronizar|sincroniza(?:lo)?|subir|sube|poner|pon(?:lo)?|hacerlo|hazlo)\b/i.test(normalized);
  if (!mentionsCalendar || !refersToPreviousAction || !syncAction) return null;
  return { requested: true };
}

module.exports = { parseCalendarSyncCommand };
