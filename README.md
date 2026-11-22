# Eve - Asistente mascota de escritorio

## Descripción

Eve es una compañera local que vive en tu PC como una mascota con personalidad: te recuerda cosas, apunta tareas, te ayuda a enfocarte, habla con voz propia y responde en lenguaje natural.

## Requisitos

- Node.js v18+ (recomendado v20 LTS)
- Windows 10/11
- Ollama instalado (para el cerebro de IA)
- GPU NVIDIA con 8GB+ VRAM (recomendado)

## Instalación

```bash
npm install
```

## Uso

```bash
npm start
```

## Estructura del proyecto

```
eve/
├── main/           # Proceso principal de Electron
├── renderer/       # Interfaz HTML/CSS/JS
├── db/             # Base de datos SQLite
├── brain/          # Cerebro de IA y herramientas
├── config/         # Archivos de configuración
├── PLAN_ASISTENTE.md  # Plan de desarrollo
└── personalidad.md  # Personalidad de Eve
```

## Fases de desarrollo

Consulta el [PLAN_ASISTENTE.md](./PLAN_ASISTENTE.md) para ver las fases de implementación.

## Licencia

MIT
