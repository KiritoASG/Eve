const crypto = require('crypto');

function getConfig() {
  return {
    url: String(process.env.EVE_CALENDAR_APPS_SCRIPT_URL || '').trim(),
    secret: String(process.env.EVE_CALENDAR_BRIDGE_SECRET || '').trim(),
    timezone: String(process.env.EVE_CALENDAR_TIMEZONE || 'Europe/Berlin').trim()
  };
}

function isConfigured() {
  const { url, secret } = getConfig();
  return url.startsWith('https://script.google.com/macros/s/') && url.endsWith('/exec') && secret.length >= 32;
}

async function bridgeCall(payload) {
  const { url, secret } = getConfig();
  if (!isConfigured()) throw new Error('Google Calendar no está configurado en Eve.');

  const timestamp = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomBytes(24).toString('base64url');
  const payloadText = JSON.stringify(payload);
  const message = `${timestamp}\n${nonce}\n${payloadText}`;
  const signature = crypto.createHmac('sha256', secret).update(message, 'utf8').digest('base64url');

  console.log('[Calendar] bridgeCall → acción:', payload.action, '| secreto longitud:', secret.length, '| firma calculada:', signature.length, 'chars');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ timestamp, nonce, payload, signature }),
      signal: controller.signal,
      redirect: 'follow'
    });
    const result = await response.json();
    console.log('[Calendar] bridgeCall ← HTTP', response.status, '| ok:', result?.ok, '| error:', result?.error || '(ninguno)');
    if (!response.ok || result?.ok !== true || !result.result || typeof result.result !== 'object') {
      throw new Error(result?.error || `Google Calendar respondió con HTTP ${response.status}.`);
    }
    // Para acciones de borrado, exigir confirmación explícica de Apps Script
    if (payload.action === 'delete') {
      const r = result.result;
      if (r.deleted !== true) {
        console.error('[Calendar] Borrado sin confirmación de Google:', JSON.stringify(r));
        throw new Error('Google Calendar no confirmó el borrado del evento.');
      }
    }
    return result.result;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Google Calendar tardó demasiado en responder.');
    console.error('[Calendar] bridgeCall ERROR:', error.message);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function dateParts(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('La fecha del recordatorio no es válida.');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: getConfig().timezone,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date).reduce((output, item) => {
    if (item.type !== 'literal') output[item.type] = item.value;
    return output;
  }, {});
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}

async function createReminder(text, dateTime) {
  const { day, hour, minute } = dateParts(dateTime);
  return bridgeCall({ action: 'create', title: String(text).trim(), day, hour, minute });
}

async function deleteEvent(id, calendarId = null, title = '', start = '') {
  const day = String(start || '').slice(0, 10);
  return bridgeCall({
    action: 'delete',
    id: String(id),
    ...(calendarId ? { calendarId: String(calendarId) } : {}),
    ...(title ? { title: String(title) } : {}),
    ...(day ? { day } : {})
  });
}

async function deleteEventByTitle(title, day = null) {
  return bridgeCall({ action: 'delete', title: String(title).trim(), ...(day ? { day } : {}) });
}

async function renameEvent(id, title) {
  return bridgeCall({ action: 'rename', id: String(id), title: String(title).trim() });
}

async function moveEvent(title, dateTime) {
  const { day, hour, minute } = dateParts(dateTime);
  return bridgeCall({ action: 'move', title: String(title).trim(), day, hour, minute });
}

async function listUpcoming(days = 60) {
  return bridgeCall({ action: 'list_upcoming', days: Math.max(1, Math.min(Number(days) || 60, 90)) });
}

async function listRange(startDay, endDay) {
  const parse = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) throw new Error('El rango de Calendar no es válido.');
    const date = new Date(`${value}T12:00:00`);
    if (Number.isNaN(date.getTime())) throw new Error('El rango de Calendar no es válido.');
    return date;
  };
  const start = parse(startDay);
  const end = parse(endDay);
  const days = Math.round((end - start) / 86400000) + 1;
  if (days < 1 || days > 14) throw new Error('Solo puedo consultar rangos de hasta 14 días.');
  const requests = Array.from({ length: days }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    return bridgeCall({ action: 'list', day: date });
  });
  const results = await Promise.all(requests);
  const uniqueEvents = new Map();
  for (const event of results.flatMap(result => result.events || [])) {
    const key = `${event.calendarId || ''}|${event.id || `${event.summary || ''}|${event.start || ''}`}`;
    if (!uniqueEvents.has(key)) uniqueEvents.set(key, event);
  }
  const events = [...uniqueEvents.values()];
  return { events: events.sort((a, b) => String(a.start).localeCompare(String(b.start))) };
}

module.exports = { isConfigured, createReminder, deleteEvent, deleteEventByTitle, renameEvent, moveEvent, listUpcoming, listRange };
