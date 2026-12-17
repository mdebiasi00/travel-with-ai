import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { runTool } from '../lib/result.js';
import { TRANSITOUS_TRANSIT_MODES } from '../providers/transitous.js';
import { Coordinates, IsoDateTime } from '../schemas/common.js';
import { READ_ONLY_REMOTE, type ToolDeps } from './types.js';

const DESCRIPTION = `Cerca collegamenti con i mezzi pubblici (treni, treni notte, bus, traghetti, metro, tram) tra due coordinate, usando Transitous (open data GTFS, motore MOTIS).

Restituisce orari e cambi, NON prezzi né biglietti. Le opzioni sono già nel formato Journey: si possono passare direttamente a evaluate_journeys, aggiungendo i prezzi quando li trovi altrove.
Utile per: tratte via terra, collegamenti aeroporto → porto → centro, e per scoprire combinazioni insolite (treni notte, traghetti di linea, bus locali).
Limiti: servizio volontario "best effort"; usabile solo da progetti open source e non commerciali; circa 700 ricerche al giorno al massimo; risultati in cache per 10 minuti; copertura che dipende dagli open data del paese.
Se il tool risponde PROVIDER_DISABLED o PROVIDER_NOT_CONFIGURED, di' all'utente che la ricerca orari non è attiva: non inventare orari.
Output: { provider, journeys[], cancelledItinerariesSkipped, attribution, fetchedAt, notes[] }. Mostra sempre il testo di attribution.`;

/** Registra il tool search_public_transport. */
export function registerPublicTransport(server: McpServer, deps: ToolDeps): void {
  server.registerTool(
    'search_public_transport',
    {
      title: 'Orari dei mezzi pubblici (open data)',
      description: DESCRIPTION,
      inputSchema: {
        from: Coordinates.describe('Coordinate di partenza'),
        to: Coordinates.describe('Coordinate di arrivo'),
        fromName: z.string().min(1).max(200).optional().describe('Nome leggibile della partenza, da mostrare nei risultati'),
        toName: z.string().min(1).max(200).optional().describe('Nome leggibile dell\'arrivo'),
        time: IsoDateTime.optional().describe(
          'Ora di partenza (o di arrivo se arriveBy=true), ISO 8601 con fuso. Se omessa: adesso.',
        ),
        arriveBy: z.boolean().default(false).describe('true: "time" è l\'ora entro cui arrivare'),
        maxItineraries: z.number().int().min(1).max(10).default(5).describe('Numero massimo di opzioni'),
        transitModes: z
          .array(z.enum(TRANSITOUS_TRANSIT_MODES))
          .min(1)
          .optional()
          .describe('Limita i mezzi, es. ["NIGHT_RAIL"] per i soli treni notte, ["FERRY"] per i traghetti. Se omesso: tutti.'),
      },
      annotations: READ_ONLY_REMOTE,
    },
    async (args) =>
      runTool('search_public_transport', deps.logger, async () => ({
        ...(await deps.transitous.plan({
          from: args.from,
          to: args.to,
          fromName: args.fromName,
          toName: args.toName,
          time: args.time,
          arriveBy: args.arriveBy,
          maxItineraries: args.maxItineraries,
          transitModes: args.transitModes,
        })),
      })),
  );
}
