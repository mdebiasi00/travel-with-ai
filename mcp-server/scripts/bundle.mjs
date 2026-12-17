#!/usr/bin/env node
/**
 * Crea dist/travel-mcp.mjs: il server MCP in un unico file con tutte le dipendenze.
 * Il plugin lo avvia con `node` senza bisogno di `npm install` (versionato nel repository).
 * Usa esbuild-wasm (WebAssembly, nessun binario nativo: compatibile con Smart App Control).
 *
 * `node scripts/bundle.mjs`          scrive il file
 * `node scripts/bundle.mjs --check`  verifica che il file versionato sia aggiornato
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild-wasm';

const root = fileURLToPath(new URL('..', import.meta.url));
const outfile = 'dist/travel-mcp.mjs';
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export const bundleOptions = {
  absWorkingDir: root,
  entryPoints: ['src/index.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  legalComments: 'eof',
  logLevel: 'warning',
  banner: {
    js: [
      `// travel-with-ai MCP server v${pkg.version}: file generato da scripts/bundle.mjs, non modificarlo a mano.`,
      "import { createRequire as __travelCreateRequire } from 'node:module';",
      'const require = __travelCreateRequire(import.meta.url);',
    ].join('\n'),
  },
};

const normalize = (text) => text.replace(/\r\n/g, '\n');

if (process.argv.includes('--check')) {
  const result = await build({ ...bundleOptions, write: false });
  const fresh = normalize(result.outputFiles[0].text);
  let committed = '';
  try {
    committed = normalize(readFileSync(new URL(`../${outfile}`, import.meta.url), 'utf8'));
  } catch {
    // file assente: risulterà non aggiornato
  }
  if (fresh !== committed) {
    console.error(`${outfile} non è aggiornato: esegui "npm run build" e includilo nel commit.`);
    process.exit(1);
  }
  console.error(`${outfile} è aggiornato.`);
} else {
  await build(bundleOptions);
  console.error(`Scritto ${outfile} (v${pkg.version}).`);
}
