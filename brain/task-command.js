const WEEKDAYS = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  miércoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
  sábado: 6
};

function parseTime(text) {
  const match = text.match(/\ba\s+las?\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|hs|h|horas)?\b|\b(\d{1,2}):(\d{2})\s*(am|pm|hs|h|horas)\b|\b(\d{1,2})\s*(am|pm)\b/i);
  if (!match) return null;

  let hour = Number(match[1] || match[4] || match[7]);
  const minute = Number(match[2] || match[5] || 0);
  const meridiem = String(match[3] || match[6] || match[8] || '').toLowerCase();
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;

  return { hour, minute, text: match[0] };
}

function parseDate(text, now) {
  const lower = text.toLowerCase();
  const target = new Date(now);
  let found = false;

  if (/\bpasado\s+mañana\b/i.test(lower)) {
    target.setDate(target.getDate() + 2);
    found = true;
  } else if (/\bmañana\b/i.test(lower)) {
    target.setDate(target.getDate() + 1);
    found = true;
  } else if (/\bhoy\b/i.test(lower)) {
    found = true;
  } else {
    const weekdayMatch = lower.match(/\b(?:el\s+)?(domingo|lunes|martes|mi[eé]rcoles|jueves|viernes|s[áa]bado)\b/i);
    if (weekdayMatch) {
      const key = weekdayMatch[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const desiredDay = WEEKDAYS[key] ?? WEEKDAYS[weekdayMatch[1].toLowerCase()];
      let daysAhead = (desiredDay - target.getDay() + 7) % 7;
      if (daysAhead === 0) daysAhead = 7;
      target.setDate(target.getDate() + daysAhead);
      found = true;
    }
  }

  return { target, found };
}

function parseCreateTaskCommand(message, now = new Date()) {
  if (!/\b(?:crea|crear|crees|anota|anotar|agrega|agregar|añade|añadir|programa|programar)\b/i.test(message)) return null;
  const taskMatch = message.match(/\b(?:una\s+)?tarea\b/i);
  if (!taskMatch) return null;

  const remaining = message.slice(taskMatch.index + taskMatch[0].length);
  const time = parseTime(remaining);
  const { target, found: hasDate } = parseDate(remaining, now);
  let title = remaining
    .replace(/\bpasado\s+mañana\b/gi, ' ')
    .replace(/\bmañana\b|\bhoy\b/gi, ' ')
    .replace(/\b(?:el\s+)?domingo\b|\b(?:el\s+)?lunes\b|\b(?:el\s+)?martes\b|\b(?:el\s+)?mi[eé]rcoles\b|\b(?:el\s+)?jueves\b|\b(?:el\s+)?viernes\b|\b(?:el\s+)?s[áa]bado\b/gi, ' ')
    .replace(/\ba\s+las?\s+\d{1,2}(?::\d{2})?\s*(?:am|pm|hs|h|horas)?\b|\b\d{1,2}:\d{2}\s*(?:am|pm|hs|h|horas)\b|\b\d{1,2}\s*(?:am|pm)\b/gi, ' ')
    .replace(/[.,!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:de|para|el|a|las|la|y|en)\s+)+/i, '')
    .replace(/(?:\s+(?:y|a las|a la|para|de))+\s*$/i, '')
    .trim();

  if (!title) return null;
  if (/^al\s+/i.test(title)) title = `Ir ${title}`;
  else if (/^a\s+/i.test(title)) title = `Ir ${title}`;

  if (!time) return { title, dueAt: null };

  target.setHours(time.hour, time.minute, 0, 0);
  if (!hasDate && target <= now) target.setDate(target.getDate() + 1);
  return { title, dueAt: target.toISOString() };
}

module.exports = { parseCreateTaskCommand };
