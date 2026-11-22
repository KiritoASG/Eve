function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function reminderSearchTokens(value) {
  const withoutDate = String(value || '')
    .replace(/\b(?:pasado\s+mañana|mañana|ayer|anoche|hoy)\b/gi, ' ')
    .replace(/\b(?:el\s+)?\d{1,2}\s*(?:de\s+)?(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|jun|jul|ago|sep|oct|nov|dic)\b/gi, ' ')
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, ' ')
    .replace(/\b(?:a\s+las?\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm|hs|h|horas)?\b/gi, ' ');
  const ignored = new Set(['de', 'del', 'el', 'la', 'las', 'los', 'un', 'una', 'que', 'me', 'mi', 'por', 'favor', 'recordatorio', 'aviso', 'evento', 'cita', 'calendar', 'calendario', 'google', 'tengo', 'quiero', 'borra', 'borrar', 'elimina', 'eliminar', 'dice', 'llamado', 'llamada', 'sobre']);
  return normalize(withoutDate).split(' ').filter(token => token && !ignored.has(token));
}

function reminderTokenMatchScore(queryTokens, candidateTokens) {
  const query = [...new Set(queryTokens || [])];
  const candidate = [...new Set(candidateTokens || [])];
  if (!query.length || !candidate.length) return 0;
  const candidateSet = new Set(candidate);
  const matched = query.filter(token => candidateSet.has(token)).length;
  if (matched === query.length) return 1;
  if (matched < 2) return 0;
  const precision = matched / query.length;
  const recall = matched / candidate.length;
  return (2 * precision * recall) / (precision + recall);
}

function parseDeleteReminderCommand(message) {
  const value = String(message || '').trim();
  const normalized = normalize(value);
  const deleteVerb = /\b(?:b[oó]rr(?:a|á|ar|ame|arme|alo|arla|arlo|alos|arlas)|elimin(?:a|á|ar|ame|arme|alo|arla|arlo)|cancel(?:a|á|ar|ame|arme|alo|arlo)|quit(?:a|á|ar|ame|alo|arlo)|remuev(?:e|as|a|an|en)|remover)\b/i;
  const verbMatch = value.match(deleteVerb);
  const categoryMatch = value.match(/\b(?:recordatorio|aviso|evento|cita|calendar|calendario)s?\b/i);
  const followUp = /\b(?:prueba|intenta|intentalo|vuelve\s+a\s+intentar|otra\s+vez)\b.*\b(?:borrarlo|borrarla|borrar|eliminarlo|eliminarla|quitarlo|cancelarlo)\b/i.test(normalized);
  const pronounDelete = /\b(?:borralo|borrarlo|eliminalo|eliminarlo|quit(?:alo|arlo)|cancelarlo)\b/i.test(normalized);
  if (!verbMatch && !followUp && !pronounDelete) return null;

  const taskIntent = /\b(?:tarea|tareas|habito|habitos)\b/i.test(normalized);
  if (taskIntent && !categoryMatch) return null;
  const latest = /\b(?:ultimo|ultima|mas reciente|reciente)\b/i.test(normalized);
  if (followUp || pronounDelete) return { title: '', refersToPrevious: true, latest };

  let title = categoryMatch && (!verbMatch || categoryMatch.index >= verbMatch.index)
    ? value.slice(categoryMatch.index + categoryMatch[0].length)
    : verbMatch ? value.slice(verbMatch.index + verbMatch[0].length) : '';
  title = title
    .replace(/\b(?:creado|creada|creados|creadas|que\s+cree|que\s+cre[eé]|en\s+google\s+calendar|de\s+google\s+calendar|google\s+calendar|calendar|calendario)\b.*$/i, ' ')
    .replace(/^\s*(?:(?:de|del|para|sobre|que|por\s+favor|mi|ese|esa|este|esta|el|la|un|una|los|las)\s+)+/i, '')
    .replace(/[¿?¡!.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (/^(?:ese|este|el|ese de ahi|el ultimo|la ultima|el mas reciente|el proximo|todos|los|que cree|que cre[eé]|)$/i.test(normalize(title))) {
    title = '';
  }

  return { title, refersToPrevious: false, latest };
}

function parseListReminderCommand(message) {
  const value = String(message || '').trim();
  if (/\b(?:agenda|calendario|calendar|eventos?|citas?)\b/i.test(value)) return false;
  if (!/\b(?:recordatorios?|avisos?)\b/i.test(value)) return false;
  const normalized = normalize(value);
  return /\b(?:que|cuales|lista|listar|muestra|muestrame|muestre|muestren|ver|tengo|hay|dime|mis|recuerdame|recordame|semana|proximos?)\b/.test(normalized)
    && !/\b(?:borra|borrar|elimina|eliminar|cancel|quita|crea|crear|anota|programa|agrega|anade|ponme)\b/.test(normalized);
}

module.exports = { parseDeleteReminderCommand, parseListReminderCommand, normalizeReminderText: normalize, reminderSearchTokens, reminderTokenMatchScore };
