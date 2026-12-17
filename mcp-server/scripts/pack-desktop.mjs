#!/usr/bin/env node
/**
 * Crea l'estensione per la chat di Claude Desktop: release/travel-with-ai-<versione>.mcpb
 * (manifest in desktop/manifest.json, server impacchettato in dist/travel-mcp.mjs).
 * Si installa con un doppio clic sul file, oppure da Impostazioni → Estensioni.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mcpRoot = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = join(mcpRoot, '..');
const pkg = JSON.parse(readFileSync(join(mcpRoot, 'package.json'), 'utf8'));
const staging = join(repoRoot, 'release', 'desktop-extension');
const output = join(repoRoot, 'release', `travel-with-ai-${pkg.version}.mcpb`);

rmSync(staging, { recursive: true, force: true });
mkdirSync(join(staging, 'server'), { recursive: true });
copyFileSync(join(mcpRoot, 'dist', 'travel-mcp.mjs'), join(staging, 'server', 'travel-mcp.mjs'));
const manifest = JSON.parse(readFileSync(join(repoRoot, 'desktop', 'manifest.json'), 'utf8'));
manifest.version = pkg.version;
writeFileSync(join(staging, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

const mcpbPkgPath = join(mcpRoot, 'node_modules', '@anthropic-ai', 'mcpb', 'package.json');
const mcpbPkg = JSON.parse(readFileSync(mcpbPkgPath, 'utf8'));
const cli = join(dirname(mcpbPkgPath), typeof mcpbPkg.bin === 'string' ? mcpbPkg.bin : mcpbPkg.bin.mcpb);

execFileSync(process.execPath, [cli, 'validate', join(staging, 'manifest.json')], { stdio: 'inherit' });
execFileSync(process.execPath, [cli, 'pack', staging, output], { stdio: 'inherit' });
console.error(`\nEstensione pronta: ${output}`);
