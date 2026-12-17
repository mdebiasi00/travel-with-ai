import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { SOURCES, type SourceCategory } from '../catalog/sources.js';
import { runTool } from '../lib/result.js';
import { READ_ONLY_LOCAL, type ToolDeps } from './types.js';

const CATEGORIES = ['flights', 'trains', 'buses', 'ferries', 'multimodal', 'lodging', 'maps', 'fx', 'unusual'] as const satisfies readonly SourceCategory[];

/** Registra il tool list_data_sources. */
export function registerDataSources(server: McpServer, deps: ToolDeps): void {
  server.registerTool(
    'list_data_sources',
    {
      title: 'Fonti dati disponibili',
      description: `Elenca le fonti di dati del plugin per categoria: come si raggiungono (server MCP del plugin, MCP opzionale da aggiungere, tool locale, connettore Claude da attivare, API con chiave non ancora integrata, MCP comunitario non attivato, solo link), se sono ufficiali, cosa richiedono e una stima soggettiva di affidabilità (azienda e strumento, 0-100).
Usalo all'inizio di una pianificazione per sapere dove cercare, e quando una fonte non risponde per trovare un'alternativa o il link da dare all'utente.
Output: { sources[], localStatus }.`,
      inputSchema: {
        category: z.enum(CATEGORIES).optional().describe('Filtra per categoria. Se omessa: tutte.'),
      },
      annotations: READ_ONLY_LOCAL,
    },
    async (args) =>
      runTool('list_data_sources', deps.logger, () => ({
        sources: SOURCES.filter((s) => !args.category || s.categories.includes(args.category)),
        localStatus: {
          transitous: deps.transitous.status(),
          frankfurter: { enabled: true, configured: true },
        },
      })),
  );
}
