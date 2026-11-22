function parseDeleteTaskCommand(message) {
  const value = String(message || '').trim();
  const match = value.match(/\b(?:borra|borrar|elimina|eliminar|quita|quitar|suprime|suprimir)\b/i);
  if (!match) return null;
  if (!/\b(?:tarea|tareas)\b/i.test(value)) return null;

  let title = value.slice(match.index + match[0].length)
    .replace(/^\s*(?:la\s+|el\s+|las\s+|los\s+|tarea\s*|tareas\s*|de\s+|que\s+|por\s+favor\s+)*/i, '')
    .replace(/[¿?¡!.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title) return { title: '' };
  return { title };
}

module.exports = { parseDeleteTaskCommand };
