import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { runTool } from '../lib/result.js';
import { PHOTON_LANGUAGES } from '../providers/photon.js';
import { Coordinates } from '../schemas/common.js';
import { READ_ONLY_REMOTE, type ToolDeps } from './types.js';

const DESCRIPTION = `Trova le coordinate di un luogo per nome: città, quartiere, monumento, stazione, aeroporto, porto, indirizzo.

Usalo SEMPRE quando servono coordinate (ricerca hotel per raggio di trivago, rank_by_proximity, search_public_transport, trasferimenti tra nodi): non scrivere mai coordinate a memoria.
Restituisce più candidati: scegli quello giusto guardando tipo (es. "railway:station", "aeroway:aerodrome", "amenity:ferry_terminal", "place:city") e indirizzo; se sono ambigui chiedi all'utente.
Fonte: Photon (komoot) su dati OpenStreetMap, gratuito e senza chiave; cache di 7 giorni. Mostra l'attribuzione quando usi i risultati.
Output: { provider, candidates[{ name, kind, address, countryCode, coord }], attribution, fetchedAt }.`;

const GeocodeInput = z.object({
  query: z.string().min(2).max(200).describe('Cosa cercare, es. "Porto di Ponza", "Napoli Centrale", "Colosseo Roma"'),
  limit: z.number().int().min(1).max(10).default(5).describe('Numero massimo di candidati'),
  lang: z
    .enum(PHOTON_LANGUAGES)
    .default('default')
    .describe('Lingua dei nomi: default (nome locale), en, de, fr. L\'italiano non è supportato: usa default.'),
  near: Coordinates.optional().describe('Facoltativo: coordinate vicino a cui preferire i risultati'),
});

/** Registra il tool geocode_place. */
export function registerGeocode(server: McpServer, deps: ToolDeps): void {
  server.registerTool(
    'geocode_place',
    {
      title: 'Coordinate di un luogo',
      description: DESCRIPTION,
      inputSchema: GeocodeInput.shape,
      annotations: READ_ONLY_REMOTE,
    },
    async (args) => runTool('geocode_place', deps.logger, async () => ({ ...(await deps.photon.search(args)) })),
  );
}
