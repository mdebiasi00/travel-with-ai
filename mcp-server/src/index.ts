#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { stderrLogger } from './lib/logger.js';
import { createServer } from './server.js';

async function main(): Promise<void> {
  const server = createServer();
  await server.connect(new StdioServerTransport());
  stderrLogger.info('server MCP avviato su stdio');
}

main().catch((err: unknown) => {
  console.error('[travel] avvio fallito:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
