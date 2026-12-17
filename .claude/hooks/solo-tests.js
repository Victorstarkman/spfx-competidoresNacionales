#!/usr/bin/env node
// Hook PreToolUse del agente tester. Bloquea (exit 2) todo lo que escriba
// fuera de src/**/__tests__/ y los comandos de Bash que puedan modificar otros archivos.
const path = require('path');

let entrada = '';
process.stdin.on('data', (d) => (entrada += d));
process.stdin.on('end', () => {
  let datos;
  try {
    datos = JSON.parse(entrada);
  } catch (e) {
    bloquear('No se pudo leer la entrada del hook.');
  }
  const herramienta = datos.tool_name;
  const args = datos.tool_input || {};
  const raiz = path.resolve(process.env.CLAUDE_PROJECT_DIR || datos.cwd || process.cwd());

  if (herramienta === 'Write' || herramienta === 'Edit') {
    const destino = path.resolve(raiz, args.file_path || '');
    const rel = path.relative(raiz, destino).split(path.sep).join('/');
    const permitido = /^src\/(.+\/)?__tests__\/.+/.test(rel);
    if (!permitido) {
      bloquear(
        'El tester solo puede escribir dentro de src/**/__tests__/ (ahí es donde Jest busca los tests). Ruta rechazada: ' + rel
      );
    }
    process.exit(0);
  }

  if (herramienta === 'Bash') {
    const cmd = String(args.command || '');
    const permitidos = /^\s*(cd\s+\S+\s*&&\s*)?(npm\s+(test|run)|npx\s+(heft|jest)|heft|jest|ls|cat|grep|find|pwd|git\s+(status|diff|log))\b/;
    const peligrosos = /(>|\btee\b|\bsed\s+-i|\brm\b|\bmv\b|\bcp\b|\btouch\b|\bmkdir\b|\bchmod\b|\bnpm\s+(i|install|add|uninstall|update)\b|\bnpx\s+(?!heft|jest)|\bgit\s+(add|commit|checkout|reset|restore|clean|stash|push)\b|\bheft\s+clean\b|`|\$\(|;|\|\||\|)/;
    if (!permitidos.test(cmd) || peligrosos.test(cmd)) {
      bloquear(
        'Comando no permitido para el tester. Solo puede ejecutar tests (npm test, npm run build, heft test, jest) y leer información (ls, cat, grep, find, git status/diff/log), sin redirecciones ni pipes.'
      );
    }
  }
  process.exit(0);
});

function bloquear(mensaje) {
  process.stderr.write(mensaje + '\n');
  process.exit(2);
}
