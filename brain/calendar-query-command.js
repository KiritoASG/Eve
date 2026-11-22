function parseCalendarQuery(message) {
  const value = String(message || '').trim();
  if (!/\b(?:agenda|calendario|calendar|eventos?|citas?)\b/i.test(value)) return null;
  if (!/\b(?:qu[eé]|qu[eé] tengo|qu[eé] hay|mostrar|muestra|mu[eé]strame|muestre|muestren|ens[eé]ñame|listar|lista|ver|revisar|consultar|buscar|dime|cu[eé]ntame|tengo|hay|esta semana|semana actual|este mes|mes actual|mes que viene|pr[oó]ximo mes|siguiente mes|pr[oó]xim[oa]s?)\b/i.test(value)) return null;
  return { dayPhrase: value };
}

function dateString(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getRequestedCalendarDay(text, now = new Date()) {
  const value = String(text || '').toLowerCase();
  const target = new Date(now);
  if (/\bpasado\s+ma[ñn]ana\b/.test(value)) target.setDate(target.getDate() + 2);
  else if (/\bma[ñn]ana\b/.test(value)) target.setDate(target.getDate() + 1);
  else if (/\b(?:ayer|anoche)\b/.test(value)) target.setDate(target.getDate() - 1);
  else if (/\bhoy\b/.test(value)) return dateString(target);
  else {
    const match = value.match(/\b(?:el\s+)?(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/i);
    if (!match) return null;
    const months = { enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6, agosto: 7, septiembre: 8, setiembre: 8, octubre: 9, noviembre: 10, diciembre: 11 };
    const day = Number(match[1]);
    const month = months[match[2].toLowerCase()];
    const candidate = new Date(target.getFullYear(), month, day);
    if (candidate.getMonth() !== month || candidate.getDate() !== day) return null;
    if (candidate < now) candidate.setFullYear(candidate.getFullYear() + 1);
    target.setTime(candidate.getTime());
  }
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
}

function getRequestedCalendarRange(text, now = new Date()) {
  const value = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const nextMonday = new Date(today);
  nextMonday.setDate(today.getDate() + ((8 - today.getDay()) % 7 || 7));

  if (/\b(?:esta semana|semana actual)\b/.test(value)) {
    const start = new Date(today);
    start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { startDay: dateString(start), endDay: dateString(end), label: 'esta semana' };
  }
  if (/\b(?:la semana que viene|proxima semana|siguiente semana)\b/.test(value)) {
    const end = new Date(nextMonday);
    end.setDate(nextMonday.getDate() + 6);
    return { startDay: dateString(nextMonday), endDay: dateString(end), label: 'la próxima semana' };
  }
  if (/\b(?:este mes|mes actual)\b/.test(value)) {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return { startDay: dateString(start), endDay: dateString(end), label: 'este mes' };
  }
  if (/\b(?:el mes que viene|mes que viene|proximo mes|siguiente mes)\b/.test(value)) {
    const start = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 2, 0);
    return { startDay: dateString(start), endDay: dateString(end), label: 'el mes que viene' };
  }
  const day = getRequestedCalendarDay(text, now);
  if (day) return { startDay: day, endDay: day, label: day };
  return null;
}

module.exports = { parseCalendarQuery, getRequestedCalendarDay, getRequestedCalendarRange, dateString };
