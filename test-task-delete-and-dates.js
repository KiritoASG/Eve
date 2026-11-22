// Pruebas de los dos cambios: borrado de tareas y fechas absolutas
// Ejecutar: node test-task-delete-and-dates.js

const { parseDeleteTaskCommand } = require('./brain/task-delete-command');
const { parseCreateReminderCommand } = require('./brain/reminder-command');

let passed = 0;
let failed = 0;

function assert(name, condition) {
  if (condition) {
    console.log(`✅ ${name}`);
    passed++;
  } else {
    console.log(`❌ ${name}`);
    failed++;
  }
}

console.log('=== 1. Parser de borrado de tareas ===\n');

// Debe reconocer verbos de borrado + "tarea"
let result = parseDeleteTaskCommand('elimina la tarea de ir a ver a mi novia');
assert('elimina la tarea de ir a ver a mi novia', result && result.title === 'ir a ver a mi novia');

result = parseDeleteTaskCommand('borra la tarea comprar pan');
assert('borra la tarea comprar pan', result && result.title === 'comprar pan');

result = parseDeleteTaskCommand('borrar la tarea de llamar al dentista');
assert('borrar la tarea de llamar al dentista', result && result.title === 'llamar al dentista');

result = parseDeleteTaskCommand('quita la tarea limpiar la casa');
assert('quita la tarea limpiar la casa', result && result.title === 'limpiar la casa');

result = parseDeleteTaskCommand('eliminar tarea enviar informe');
assert('eliminar tarea enviar informe', result && result.title === 'enviar informe');

// No debe confundirse con otras órdenes
result = parseDeleteTaskCommand('crea una tarea nueva');
assert('crea una tarea nueva → null', result === null);

result = parseDeleteTaskCommand('completa la tarea ir al banco');
assert('completa la tarea ir al banco → null', result === null);

result = parseDeleteTaskCommand('elimina el recordatorio de salir');
assert('elimina el recordatorio → null (no es tarea)', result === null);

result = parseDeleteTaskCommand('borra el evento de mañana');
assert('borra el evento → null (no es tarea)', result === null);

// Título vacío
result = parseDeleteTaskCommand('borra la tarea');
assert('borra la tarea → título vacío', result && result.title === '');

console.log('\n=== 2. Fechas absolutas en recordatorios ===\n');

const now = new Date('2026-11-22T14:20:00+01:00');

// Fecha absoluta con hora numérica y título
result = parseCreateReminderCommand('crea una cita de dentista para el 25 de noviembre a las 17:00', now);
assert('25 de noviembre → fecha correcta', result && result.dueAt && result.dueAt.startsWith('2026-11-25'));
assert('25 de noviembre → título limpio', result && result.title && result.title.includes('dentista') && !result.title.includes('25 de noviembre'));
assert('25 de noviembre → calendarEvent', result && result.calendarEvent === true);

// Fecha absoluta sin hora (needsDate es aceptable si no hay hora)
result = parseCreateReminderCommand('crea un evento de reunion para el 1 de enero', now);
assert('1 de enero → fecha detectada', result && result.dueAt && result.dueAt.startsWith('2027-01-01'));
assert('1 de enero → título limpio', result && result.title && !result.title.includes('1 de enero'));
assert('1 de enero → calendarEvent', result && result.calendarEvent === true);

// "Mañana" sigue funcionando
result = parseCreateReminderCommand('crea un recordatorio de comprar leche para mañana a las 10:00', now);
assert('mañana → fecha correcta', result && result.dueAt && result.dueAt.startsWith('2026-11-23'));
assert('mañana → título limpio', result && result.title && result.title.includes('comprar leche'));

// "Hoy" sigue funcionando
result = parseCreateReminderCommand('crea un recordatorio de llamar al medico para hoy a las 18:00', now);
assert('hoy → fecha correcta', result && result.dueAt && result.dueAt.startsWith('2026-11-22'));
assert('hoy → título limpio', result && result.title && result.title.includes('llamar'));

// Día de la semana sigue funcionando
result = parseCreateReminderCommand('crea una cita de peluqueria para el sábado a las 12:00', now);
assert('sábado → fecha correcta (2026-11-28)', result && result.dueAt && result.dueAt.startsWith('2026-11-28'));
assert('sábado → título limpio', result && result.title && result.title.includes('peluqueria'));

// Frase sin intención de creación → null
result = parseCreateReminderCommand('el 25 de noviembre es mi cumpleaños', now);
assert('frase sin verbo de creación → null', result === null);

// Fecha absoluta: "el 25 de noviembre" no debe quedar en el título
result = parseCreateReminderCommand('crea un evento de prueba para el 25 de noviembre', now);
assert('título sin fecha absoluta', result && result.title && !result.title.includes('25 de noviembre'));

console.log(`\n=== Resultados: ${passed} aprobadas, ${failed} falladas ===`);
if (failed > 0) {
  process.exit(1);
}
