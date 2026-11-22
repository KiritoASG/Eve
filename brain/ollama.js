const fs = require('fs');
const path = require('path');

// Configuración de Ollama
const OLLAMA_URL = 'http://localhost:11434';
const DEFAULT_MODEL = 'qwen3.5:9b';
const KEEP_ALIVE = '5m';
const NUM_CTX = 8192;
const HISTORY_LIMIT = 20;

// Ruta al archivo de personalidad
const personalityPath = path.join(__dirname, '..', 'personalidad.md');

// Caché del prompt de personalidad
let personalityPrompt = null;

/**
 * Carga el archivo personalidad.md y lo devuelve como prompt de sistema.
 * Se cachea para no leer el archivo en cada turno.
 */
function loadPersonality() {
  if (personalityPrompt) {
    return personalityPrompt;
  }
  
  try {
    const content = fs.readFileSync(personalityPath, 'utf-8');
    personalityPrompt = content;
    console.log('[Ollama] Personalidad cargada desde:', personalityPath);
    return personalityPrompt;
  } catch (err) {
    console.error('[Ollama] Error al cargar personalidad.md:', err.message);
    // Fallback: prompt mínimo
    personalityPrompt = 'Eres Eve, una asistente personal cercana y útil. Hablas en español natural y coloquial.';
    return personalityPrompt;
  }
}

/**
 * Verifica si Ollama está disponible haciendo una petición simple.
 */
async function isAvailable() {
  try {
    console.log('[Ollama] Verificando disponibilidad en:', OLLAMA_URL);
    const response = await fetch(`${OLLAMA_URL}/api/tags`);
    console.log('[Ollama] Respuesta status:', response.status);
    if (response.ok) {
      console.log('[Ollama] Ollama disponible ✓');
    } else {
      console.log('[Ollama] Ollama no disponible, status:', response.status);
    }
    return response.ok;
  } catch (err) {
    console.error('[Ollama] Error al verificar disponibilidad:', err.name, err.message, err.cause ? err.cause.message : '');
    return false;
  }
}

/**
 * Construye la lista de mensajes para Ollama con el prompt de sistema
 * y el historial de conversación.
 */
function buildMessages(userMessage, history) {
  const systemPrompt = loadPersonality();
  
  const messages = [
    { role: 'system', content: systemPrompt }
  ];

  // Añadir historial de conversación (últimos N mensajes)
  if (history && history.length > 0) {
    const recentHistory = history.slice(-HISTORY_LIMIT);
    for (const msg of recentHistory) {
      messages.push({
        role: msg.role === 'eve' ? 'assistant' : msg.role,
        content: msg.content
      });
    }
  }

  // Añadir el mensaje actual del usuario
  messages.push({ role: 'user', content: userMessage });

  return messages;
}

/**
 * Envía un mensaje a Ollama y retorna un AsyncIterable de tokens.
 * Cada token se emite individualmente para streaming en la UI.
 * 
 * @param {string} userMessage - El mensaje del usuario
 * @param {Array} history - Historial de conversación ({role, content})
 * @param {string} model - Modelo a usar (por defecto qwen3.5:9b)
 * @returns {AsyncIterable<string>} Stream de tokens
 */
async function* chat(userMessage, history = [], model = null) {
  const selectedModel = model || DEFAULT_MODEL;
  const messages = buildMessages(userMessage, history);

  try {
    const response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: selectedModel,
        messages: messages,
        stream: true,
        // `think` es un campo de /api/chat, no una opción del runner.
        think: false,
        keep_alive: KEEP_ALIVE,
        options: {
          num_ctx: NUM_CTX
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Ollama error ${response.status}: ${errorText}`);
    }

    // Leer el stream de respuesta línea por línea
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';

    const processLine = (line) => {
      if (!line.trim()) return null;
      const json = JSON.parse(line);
      return json.message && typeof json.message.content === 'string'
        ? json.message.content
        : null;
    };
    
    while (true) {
      const { done, value } = await reader.read();
      pending += decoder.decode(value || new Uint8Array(), { stream: !done });

      // Ollama emite NDJSON, pero un objeto puede llegar dividido entre chunks.
      const lines = pending.split('\n');
      pending = done ? '' : lines.pop();

      for (const line of lines) {
        try {
          const content = processLine(line);
          if (content) yield content;
        } catch (err) {
          console.error('[Ollama] Línea NDJSON inválida:', err.message);
        }
      }

      if (done) {
        if (pending.trim()) {
          try {
            const content = processLine(pending);
            if (content) yield content;
          } catch (err) {
            console.error('[Ollama] Última línea NDJSON inválida:', err.message);
          }
        }
        break;
      }
    }
  } catch (err) {
    console.error('[Ollama] Error en chat:', err.message);
    throw err;
  }
}

/**
 * Envía un mensaje a Ollama y espera la respuesta completa.
 * Útil para casos que no necesitan streaming.
 * 
 * @param {string} userMessage - El mensaje del usuario
 * @param {Array} history - Historial de conversación
 * @param {string} model - Modelo a usar
 * @returns {Promise<string>} Respuesta completa
 */
async function chatComplete(userMessage, history = [], model = null) {
  let fullResponse = '';
  for await (const token of chat(userMessage, history, model)) {
    fullResponse += token;
  }
  return fullResponse;
}

/**
 * Obtiene la lista de modelos disponibles en Ollama.
 */
async function getAvailableModels() {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`);
    if (!response.ok) throw new Error('Ollama no disponible');
    
    const data = await response.json();
    return data.models || [];
  } catch (err) {
    console.error('[Ollama] Error al obtener modelos:', err.message);
    return [];
  }
}

/**
 * Cambia el modelo por defecto (lee de settings).
 */
function getModelFromSettings(settingsGet) {
  if (typeof settingsGet !== 'function') return DEFAULT_MODEL;
  return settingsGet('normal_model') || DEFAULT_MODEL;
}

module.exports = {
  loadPersonality,
  isAvailable,
  chat,
  chatComplete,
  getAvailableModels,
  getModelFromSettings,
  OLLAMA_URL,
  DEFAULT_MODEL
};
