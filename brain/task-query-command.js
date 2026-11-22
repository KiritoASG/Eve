function normalizeTaskText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseListTasksCommand(message) {
  const value = String(message || '').trim();
  if (!/\b(?:tareas?|pendientes)\b/i.test(value)) return false;
  return /\b(?:que|cu[aá]les|lista|listar|mu[eé]strame|ver|tengo|hay|dime|mis)\b/i.test(value)
    && !/\b(?:anota|agrega|a[ñn]ade|crea|completa|termina|marca|borra|elimina)\b/i.test(value);
}

function parseCompleteTaskCommand(message) {
  const value = String(message || '').trim();
  const match = value.match(/\b(?:completa(?:r)?|termina(?:r)?|finaliza(?:r)?|marca(?:r)?\s+(?:la\s+)?tarea|ya\s+(?:hice|termin[eé]))\b/i);
  if (!match) return null;
  let title = value.slice(match.index + match[0].length)
    .replace(/^\s*(?:(?:la|el|tarea|de|que|por\s+favor)\s+)+/i, '')
    .replace(/\s+como\s+(?:hecha?|completada?)$/i, '')
    .replace(/[¿?¡!.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { title };
}

module.exports = { parseListTasksCommand, parseCompleteTaskCommand, normalizeTaskText };
