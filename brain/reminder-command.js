const { getRequestedCalendarDay } = require('./calendar-query-command');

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
  const match = text.match(/\ba\s+las?\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|hs|h|horas)?\b|\b(\d{1,2}):(\d{2})\s*(am|pm|hs|h|horas)?\b|\b(\d{1,2})\s*(am|pm)\b/i);
  if (!match) return null;
  let hour = Number(match[1] || match[4] || match[7]);
  const minute = Number(match[2] || match[5] || 0);
  const meridiem = String(match[3] || match[6] || match[8] || '').toLowerCase();
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  const dayPart = text.slice(match.index + match[0].length, match.index + match[0].length + 22);
  if (!meridiem && /(?:de|por)\s+la\s+(?:tarde|noche)/i.test(dayPart) && hour < 12) hour += 12;
  if (hour > 23 || minute > 59) return null;
  return { hour, minute, text: match[0] };
}

function parseDate(text, now) {
  const target = new Date(now);
  const normalized = text.toLowerCase();
  if (/\bpasado\s+mañana\b/.test(normalized)) {
    target.setDate(target.getDate() + 2);
    return { target, found: true };
  }
  if (/\bmañana\b/.test(normalized)) {
    target.setDate(target.getDate() + 1);
    return { target, found: true };
  }
  if (/\bhoy\b/.test(normalized)) return { target, found: true };

  const weekday = normalized.match(/\b(?:el\s+)?(domingo|lunes|martes|mi[eé]rcoles|jueves|viernes|s[áa]bado)\b/i);
  if (weekday) {
    const key = weekday[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let days = (WEEKDAYS[key] - target.getDay() + 7) % 7;
    if (days === 0) days = 7;
    target.setDate(target.getDate() + days);
    return { target, found: true };
  }

  // Fechas absolutas: "25 de noviembre", "1 de enero", etc.
  // Solo se intentan después de hoy, mañana, pasado mañana y días de la semana
  const absoluteDay = getRequestedCalendarDay(text, now);
  if (absoluteDay) {
    const parts = absoluteDay.split('-');
    target.setFullYear(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return { target, found: true };
  }

  return { target, found: false };
}

function parseCreateReminderCommand(message, now = new Date()) {
  const value = String(message || '').trim();
  const cue = value.match(/\b(recordatorio|evento|cita|recu[eé]rd(?:ame|es|a)|recordame|recordarme|av[ií]s(?:ame|es)|acordame|acu[eé]rdame)\b/i);
  const createVerb = /\b(crea(?:r|me)?|anota(?:r|me)?|agrega(?:r|me)?|a[ñn]ade(?:r|me)?|programa(?:r|me)?|pon(?:me)?|quiero|necesito|hazme)\b/i.test(value);
  const cueType = cue?.[1].toLocaleLowerCase('es');
  const isCalendarEvent = cueType === 'evento' || cueType === 'cita';

  // Contexto calendario: "añade al calendario", "programa en el calendario", "crea un partido para el sábado"
  const calendarContext = /\bcalendario|calendar\b/i.test(value);
  const isCalendarIntent = calendarContext && createVerb;

  if (!cue && !isCalendarIntent) return null;
  if ((cueType === 'recordatorio' || isCalendarEvent || isCalendarIntent) && !createVerb) return null;

  // Cuando se detecta por contexto calendario sin palabra clave, rest es todo el texto
  let rest = cue ? value.slice(cue.index + cue[0].length) : value;
  rest = rest.replace(/^\s*(?:(?:que|de|para|por\s+favor)\s+)+/i, '');
  const time = parseTime(rest);
  const { target, found: hasDate } = parseDate(rest, now);

  let title = rest
    .replace(/\bpasado\s+mañana\b/gi, ' ')
    .replace(/\bmañana\b|\bhoy\b/gi, ' ')
    .replace(/\b(?:el\s+)?domingo\b|\b(?:el\s+)?lunes\b|\b(?:el\s+)?martes\b|\b(?:el\s+)?mi[eé]rcoles\b|\b(?:el\s+)?jueves\b|\b(?:el\s+)?viernes\b|\b(?:el\s+)?s[áa]bado\b/gi, ' ')
    .replace(/\b(?:el\s+)?\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/gi, ' ')
    .replace(/\ba\s+las?\s+\d{1,2}(?::\d{2})?\s*(?:am|pm|hs|h|horas)?\b|\b\d{1,2}:\d{2}\s*(?:am|pm|hs|h|horas)?\b|\b\d{1,2}\s*(?:am|pm)\b/gi, ' ')
    .replace(/\b(?:de|por)\s+la\s+(?:mañana|tarde|noche)\b/gi, ' ')
    .replace(/\b(?:en\s+)?(?:google\s+)?calendar\b|\b(?:en\s+el\s+)?calendario\b/gi, ' ')
    .replace(/\b(?:evento|cita)\b/gi, ' ')
    .replace(/\b(?:en\s+el\s+cual|en\s+la\s+cual|en\s+el\s+que|en\s+la\s+que|que\s+(?:diga|ponga|escriba|anote|tenga)|diga|ponga|escriba|anote|indique|tenga|quiero)\b/gi, ' ')
    .replace(/[.,!?¿¡:;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:que|de|para|el|la|las|los|a|y|por|favor|en|cual|tengo\s+que)\s+)+/i, '')
    .replace(/\s+(?:(?:para|en|de)\s*)+$/i, '')
    .replace(/^(?:me\s+)?(?:avises|recuerdes|recuerde|recordar)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Limpiar verbos de creación del título cuando se detecta por contexto calendario
  if (isCalendarIntent) {
    title = title
      .replace(/\b(?:crea(?:r|me)?|anota(?:r|me)?|agrega(?:r|me)?|a[ñn]ade(?:r|me)?|programa(?:r|me)?|pon(?:me)?|hazme)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^(?:(?:un|una|el|la|a|al|y|por|favor|en)\s+)+/i, '')
      .trim();
  }

  if (!title) return { title: '', dueAt: null, needsTitle: true, calendarEvent: isCalendarEvent || isCalendarIntent };

  // Un recordatorio sin hora queda para las 09:00 locales, salvo que se haya
  // dado solo una hora; en ese caso se usa hoy o mañana según corresponda.
  if (!hasDate && !time) return { title, dueAt: null, needsDate: true, calendarEvent: isCalendarEvent || isCalendarIntent };
  if (time) {
    target.setHours(time.hour, time.minute, 0, 0);
    if (!hasDate && target <= now) target.setDate(target.getDate() + 1);
    if (hasDate && target <= now && /\bhoy\b/i.test(rest)) target.setDate(target.getDate() + 1);
  } else {
    target.setHours(9, 0, 0, 0);
    if (target <= now) target.setDate(target.getDate() + 1);
  }

  return { title, dueAt: target.toISOString(), defaultedTime: !time, calendarEvent: isCalendarEvent || isCalendarIntent };
}

module.exports = { parseCreateReminderCommand };
