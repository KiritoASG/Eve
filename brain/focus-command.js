function parseFocusCommand(message) {
  const value = String(message || '').trim();
  const normalized = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const focusConcept = /\b(?:enfoque|enfocarme|enfocar|enfocate|enfoca|enfocame|pomodoro|temporizador|concentrate|concentrarme)\b/.test(normalized);
  const focusStop = /\b(?:termina|terminar|finaliza|finalizar|deten|detener|para|parar|cancela|cancelar|acaba|acabar|corta|cortar)\b.*\b(?:enfoque|pomodoro|temporizador|sesion|foco)\b/.test(normalized);
  if (focusConcept && focusStop) return { action: 'stop' };
  const focusPause = /\b(?:pausa|pausar|pausame|suspende|suspender)\b.*\b(?:enfoque|pomodoro|temporizador|sesion|foco)\b/.test(normalized);
  if (focusConcept && focusPause) return { action: 'pause' };
  const focusAction = /\b(?:pon|pone|pones|pongo|poner|poneme|ponme|ponte|inicia|iniciar|iniciame|empieza|empezar|empezame|arranca|arrancar|activa|activar|programa|programar|crea|crear|haz|hazme|enfocate|enfoca|enfocame|concentrate)\b/.test(normalized);
  const explicitlyWantsFocus = /\b(?:quiero|necesito)\s+(?:(?:que\s+me\s+)?(?:pongas|pongan|inicies|empieces|actives|crees|hagas)\b|(?:un\s+|el\s+|mi\s+)?(?:bloque\s+de\s+)?(?:enfoque|pomodoro|temporizador)\b|enfocarme\b|concentrarme\b)/.test(normalized);
  const explicitFocusAction = focusConcept && (focusAction || explicitlyWantsFocus);

  // Patrón: concepto de enfoque con duración, sin verbo explícito (ej: "enfoque de diez minutos")
  const focusNounWithDuration = focusConcept && /\b(?:de\s+)?(?:\d{1,3}|una?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|diecis[eé]is|diecisiete|dieciocho|diecinueve|veinte|veinti\w+|treinta|cuarenta|cincuenta|sesenta)\s*(?:horas?|h|minutos?|mins?|min|m)\b/i.test(normalized);

  // Patrón: "modo enfoque" o "ponme en modo enfoque" sin verbo de acción explícito
  const focusMode = focusConcept && /\bmodo\s+(?:de\s+)?enfoque\b/.test(normalized);

  if (!explicitFocusAction && !focusNounWithDuration && !focusMode) return null;

  const durationMatch = normalized.match(/\b(\d{1,3}|una?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|diecis[eé]is|diecisiete|dieciocho|diecinueve|veinte|veinti\w+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento)(?:\s+y\s+(?:uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?\s*(horas?|h|minutos?|mins?|min|m)\b/i);
  const unit = durationMatch?.[durationMatch.length - 1] || '';
  const numberWords = {
    un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
    diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
    dieciocho: 18, diecinueve: 19, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
    setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100
  };
  const parseQuantity = quantity => {
    if (/^\d+$/.test(quantity)) return Number(quantity);
    const parts = quantity.split(/\s+y\s+/);
    const base = numberWords[parts[0]] ?? (/^veinti/.test(parts[0]) ? 20 + (numberWords[parts[0].slice(6)] || 0) : NaN);
    return parts.length === 2 ? base + (numberWords[parts[1]] || NaN) : base;
  };
  const quantity = durationMatch ? parseQuantity(durationMatch[1]) : null;
  const minutes = durationMatch ? quantity * (unit.startsWith('h') ? 60 : 1) : 25;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
    return { error: 'La duración del enfoque debe ser de entre 1 y 180 minutos.' };
  }

  let intention = value
    .replace(/\b(?:por\s+)?(?:\d{1,3}|una?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|diecis[eé]is|diecisiete|dieciocho|diecinueve|veinte|veinti\w+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento)(?:\s+y\s+(?:uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?\s*(?:horas?|h|minutos?|mins?|min|m)\b/ig, ' ')
    .replace(/\b(?:por\s+favor|porfa|porfis)\b/ig, ' ')
    .replace(/\b(?:por|durante)\s+(?:un\s+)?(?:bloque\s+de\s+)?/ig, ' ')
    .replace(/\b(?:pon|pone|pones|pongo|poner|poneme|ponme|ponte|crea|crear|inicia|iniciar|iniciame|empieza|empezar|empezame|arranca|arrancar|programa|programar|activa|activar|quiero|necesito|haz|hazme|un|una|el|modo|bloque|de|enfoque|pomodoro|temporizador|enfocate|enfoca|enfocame|enfocarme|enfocar|concentrate|concentrarme|a|para|que|me)\b/ig, ' ')
    .replace(/[¿?¡!.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (intention.length > 80) intention = intention.slice(0, 80).trim();
  return { minutes, intention };
}

module.exports = { parseFocusCommand };
