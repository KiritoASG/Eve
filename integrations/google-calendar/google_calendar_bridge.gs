/**
 * Private bridge for Eve -> Google Calendar.
 * Deploy as a web app that executes as you and permits anonymous access.
 * Requests are authenticated with an HMAC secret kept in Script Properties.
 * Only list/create/move/rename/delete are exposed. Delete accepts an event ID
 * after a spoken confirmation, or an exact title with date disambiguation.
 */
function doPost(e) {
  try {
    const envelope = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const payload = envelope.payload || {};
    verifyEnvelope(envelope, payload);
    return jsonOutput({ ok: true, result: dispatchCalendar(payload) });
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err && err.message || err) });
  }
}

// Run this once from the Apps Script editor to trigger Google's Calendar consent.
function authorizeCalendar() {
  return CalendarApp.getDefaultCalendar().getName();
}

function verifyEnvelope(envelope, payload) {
  const properties = PropertiesService.getScriptProperties();
  const secret = properties.getProperty("EVE_CALENDAR_HMAC_SECRET");
  if (!secret || secret.length < 32) throw new Error("Configura EVE_CALENDAR_HMAC_SECRET en las propiedades del script.");
  const now = Math.floor(Date.now() / 1000);
  const stamp = Number(envelope.timestamp || 0);
  if (!Number.isFinite(stamp) || Math.abs(now - stamp) > 90) throw new Error("Solicitud vencida; vuelve a intentarlo.");
  const nonce = String(envelope.nonce || "");
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(nonce)) throw new Error("Nonce no válido.");
  const cache = CacheService.getScriptCache();
  const nonceKey = "eve_nonce_" + nonce;
  if (cache.get(nonceKey)) throw new Error("Solicitud repetida.");
  const payloadText = JSON.stringify(payload);
  const message = stamp + "\n" + nonce + "\n" + payloadText;
  const messageBytes = Utilities.newBlob(message).getBytes();
  const secretBytes = Utilities.newBlob(secret).getBytes();
  const expected = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(messageBytes, secretBytes)
  ).replace(/=+$/, "");
  if (!constantTimeEqual(expected, String(envelope.signature || ""))) throw new Error("Firma no válida.");
  cache.put(nonceKey, "1", 120);
}

function constantTimeEqual(left, right) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function dispatchCalendar(payload) {
  const calendar = CalendarApp.getDefaultCalendar();
  switch (String(payload.action || "")) {
    case "list": return listDay(String(payload.day || ""));
    case "list_upcoming": return listUpcoming(Number(payload.days || 30));
    case "create": return createReminder(calendar, payload);
    case "move": return moveReminder(calendar, payload);
    case "rename": return renameReminder(calendar, payload);
    case "delete": return deleteReminder(calendar, payload);
    default: throw new Error("Operación de calendario no permitida.");
  }
}

function getCalendars() {
  const calendars = CalendarApp.getAllCalendars();
  return calendars.length ? calendars : [CalendarApp.getDefaultCalendar()];
}

function findEventById(eventId, calendarId) {
  const wanted = String(eventId || "").trim();
  if (!wanted) return null;
  const wantedCalendarId = String(calendarId || "").trim();
  if (wantedCalendarId) {
    const exactCalendar = CalendarApp.getCalendarById(wantedCalendarId);
    if (exactCalendar) {
      const exactEvent = exactCalendar.getEventById(wanted);
      if (exactEvent) return { event: exactEvent, calendar: exactCalendar };
    }
  }
  for (const calendar of getCalendars()) {
    const event = calendar.getEventById(wanted);
    if (event) return { event: event, calendar: calendar };
  }
  return null;
}

function normalizeEventTitle(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase().replace(/\s+/g, " ").trim();
}

function findEventsByTitle(title, dayText, calendarId, from, to) {
  const wanted = normalizeEventTitle(title);
  if (!wanted) return [];
  let calendars = getCalendars();
  const wantedCalendarId = String(calendarId || "").trim();
  if (wantedCalendarId) {
    const exactCalendar = CalendarApp.getCalendarById(wantedCalendarId);
    if (!exactCalendar) return [];
    calendars = [exactCalendar];
  }
  const day = dayText ? parseDay(String(dayText)) : null;
  return calendars.flatMap(function (calendar) {
    const events = day ? calendar.getEventsForDay(day) : calendar.getEvents(from, to);
    return events.filter(function (event) {
      return normalizeEventTitle(event.getTitle()) === wanted;
    }).map(function (event) {
      return { event: event, calendar: calendar };
    });
  });
}

function parseDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Fecha no válida.");
  const parts = value.split("-").map(Number);
  const day = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  if (day.getFullYear() !== parts[0] || day.getMonth() !== parts[1] - 1 || day.getDate() !== parts[2]) {
    throw new Error("Fecha no válida.");
  }
  return day;
}

function listDay(dayText) {
  const day = parseDay(dayText);
  const events = getCalendars().flatMap(function (calendar) {
    return calendar.getEventsForDay(day).map(function (event) {
      return eventData(event, calendar);
    });
  });
  events.sort(function (a, b) { return String(a.start).localeCompare(String(b.start)); });
  return { events: events };
}

function listUpcoming(days) {
  days = Number.isInteger(days) ? Math.max(1, Math.min(days, 90)) : 30;
  const now = new Date();
  const end = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  const events = getCalendars().flatMap(function (calendar) {
    return calendar.getEvents(now, end).map(function (event) { return eventData(event, calendar); });
  });
  events.sort(function (a, b) { return String(a.start).localeCompare(String(b.start)); });
  return { events: events };
}

function createReminder(calendar, payload) {
  const title = String(payload.title || "").trim();
  if (!title || title.length > 250) throw new Error("El título debe tener entre 1 y 250 caracteres.");
  const day = parseDay(String(payload.day || ""));
  let event;
  if (payload.hour === null || payload.hour === undefined) {
    event = calendar.createAllDayEvent(title, day);
  } else {
    const hour = Number(payload.hour), minute = Number(payload.minute || 0);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
      throw new Error("Hora no válida.");
    }
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    event = calendar.createEvent(title, start, end);
  }
  event.addPopupReminder(0);
  return eventData(event, calendar);
}

function moveReminder(calendar, payload) {
  const title = String(payload.title || "").trim();
  const wanted = title.toLocaleLowerCase();
  if (!wanted) throw new Error("Falta el nombre del evento.");
  const now = new Date();
  const from = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
  const to = new Date(now.getTime() + 730 * 24 * 60 * 60 * 1000);
  const matches = getCalendars().flatMap(function (itemCalendar) {
    return itemCalendar.getEvents(from, to, { search: title })
      .filter(function (event) { return event.getTitle().trim().toLocaleLowerCase() === wanted; })
      .map(function (event) { return { event: event, calendar: itemCalendar }; });
  });
  if (!matches.length) throw new Error("No encontré ese evento en el próximo año.");
  if (matches.length > 1) throw new Error("Hay eventos repetidos con ese nombre; necesito un nombre más específico.");
  const event = matches[0].event;
  const eventCalendar = matches[0].calendar;
  const day = parseDay(String(payload.day || ""));
  if (payload.hour === null || payload.hour === undefined) {
    event.setAllDayDate(day);
  } else {
    const hour = Number(payload.hour), minute = Number(payload.minute || 0);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
      throw new Error("Hora no válida.");
    }
    const duration = Math.max(60 * 1000, event.getEndTime().getTime() - event.getStartTime().getTime());
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0);
    event.setTime(start, new Date(start.getTime() + duration));
  }
  return eventData(event, eventCalendar);
}

function deleteReminder(calendar, payload) {
  const eventId = String(payload.id || "").trim();
  if (eventId) {
    let found = findEventById(eventId, payload.calendarId);
    if (!found && payload.title && payload.day) {
      const matchesByDetails = findEventsByTitle(payload.title, payload.day, payload.calendarId);
      if (matchesByDetails.length === 1) found = matchesByDetails[0];
      else if (matchesByDetails.length > 1) throw new Error("Hay eventos con ese nombre y fecha en más de un calendario; indica cuál calendario quieres modificar.");
    }
    if (!found) throw new Error("No encontré ese evento en Google Calendar. Prueba actualizar la lista de eventos y vuelve a intentarlo.");
    const deletedById = eventData(found.event, found.calendar);
    found.event.deleteEvent();
    return { ...deletedById, deleted: true };
  }
  const title = String(payload.title || "").trim();
  const wanted = title.toLocaleLowerCase();
  if (!wanted) throw new Error("Falta el título exacto del recordatorio.");
  const now = new Date();
  const from = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
  const to = new Date(now.getTime() + 730 * 24 * 60 * 60 * 1000);
  const dayText = String(payload.day || "").trim();
  const matches = findEventsByTitle(title, dayText, payload.calendarId, from, to);
  if (!matches.length) throw new Error("No encontré ese evento con ese título" + (dayText ? " en esa fecha." : " en el calendario próximo."));
  if (matches.length > 1) throw new Error("Hay eventos con ese nombre en varias fechas; indica la fecha para elegir cuál borrar.");
  const event = matches[0].event;
  const deleted = eventData(event, matches[0].calendar);
  event.deleteEvent();
  return { ...deleted, deleted: true };
}

function renameReminder(calendar, payload) {
  const eventId = String(payload.id || "").trim();
  const title = String(payload.title || "").trim();
  if (!eventId) throw new Error("Falta el identificador del evento.");
  if (!title || title.length > 250) throw new Error("El título debe tener entre 1 y 250 caracteres.");
  const found = findEventById(eventId, payload.calendarId);
  if (!found) throw new Error("No encontré ese evento en Google Calendar.");
  found.event.setTitle(title);
  return eventData(found.event, found.calendar);
}

function eventData(event, calendar) {
  const tz = Session.getScriptTimeZone();
  return {
    id: event.getId(),
    calendarId: calendar ? calendar.getId() : "",
    calendarName: calendar ? calendar.getName() : "",
    summary: event.getTitle(),
    created: event.getDateCreated().toISOString(),
    start: event.isAllDayEvent()
      ? Utilities.formatDate(event.getStartTime(), tz, "yyyy-MM-dd")
      : Utilities.formatDate(event.getStartTime(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX"),
    all_day: event.isAllDayEvent()
  };
}

function jsonOutput(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
