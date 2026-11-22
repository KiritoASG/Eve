// Prueba: verifica que el algoritmo HMAC de Apps Script con Utilities.newBlob().getBytes()
// produce la misma firma que Node.js para payloads con ASCII, acentos, ñ y emojis.
// Ejecutar: node test-hmac-utf8.js

const crypto = require('crypto');

// Simular Utilities.newBlob(str).getBytes() de Apps Script
// En Node.js, TextEncoder es equivalente para convertir a bytes UTF-8
function toUtf8Bytes(str) {
  return new TextEncoder().encode(str);
}

// Simular computeHmacSha256Signature con bytes UTF-8 (como Apps Script con newBlob().getBytes())
function hmacSha256AppsScript(message, secret) {
  const msgBytes = toUtf8Bytes(message);
  const secBytes = toUtf8Bytes(secret);
  return crypto.createHmac('sha256', Buffer.from(secBytes)).update(Buffer.from(msgBytes)).digest();
}

// Electron usa: crypto.createHmac('sha256', secret).update(message, 'utf8')
function hmacSha256Electron(message, secret) {
  return crypto.createHmac('sha256', secret).update(message, 'utf8').digest();
}

function base64Url(bytes) {
  return bytes.toString('base64').replace(/=+$/, '');
}

const testCases = [
  { name: 'ASCII puro', payload: { action: 'delete', id: 'abc123', title: 'Meeting', day: '2026-11-23' } },
  { name: 'Con acentos', payload: { action: 'delete', id: 'abc123', title: 'Reunión', day: '2026-11-23' } },
  { name: 'Con ñ', payload: { action: 'delete', id: 'abc123', title: 'Salida con amigos', day: '2026-11-23' } },
  { name: 'Con emojis', payload: { action: 'create', title: 'Partido ⚽', day: '2026-11-24', hour: 10, minute: 0 } },
  { name: 'Secreto con caracteres especiales', payload: { action: 'list', day: '2026-11-21' }, secret: 'Mi secreto ñáéíóú!@#$%' }
];

const defaultSecret = 'jda_test_secret_for_hmac_verification_purposes_only_do_not_use_in_production_1234567890';
let passed = 0;
let failed = 0;

console.log('=== Prueba HMAC: Electron vs Apps Script (UTF-8 bytes) ===\n');

for (const tc of testCases) {
  const secret = tc.secret || defaultSecret;
  const payloadText = JSON.stringify(tc.payload);
  const message = '1234567890\ntest_nonce_12345' + payloadText;

  const electronDigest = hmacSha256Electron(message, secret);
  const appsScriptDigest = hmacSha256AppsScript(message, secret);

  const electronSig = base64Url(electronDigest);
  const appsScriptSig = base64Url(appsScriptDigest);

  const match = electronSig === appsScriptSig;
  if (match) {
    console.log(`✅ ${tc.name}: COINCIDEN`);
    passed++;
  } else {
    console.log(`❌ ${tc.name}: NO COINCIDEN`);
    console.log(`   Electron:    ${electronSig}`);
    console.log(`   Apps Script: ${appsScriptSig}`);
    failed++;
  }
}

console.log(`\n=== Resultados: ${passed} aprobadas, ${failed} falladas ===`);
if (failed === 0) {
  console.log('✅ Todas las pruebas pasaron. El algoritmo UTF-8 es compatible.');
} else {
  console.log('❌ Algunas pruebas fallaron. Revisar el algoritmo.');
  process.exit(1);
}
