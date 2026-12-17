import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { loadConfig, SERVER_NAME, SERVER_VERSION, userAgent, type TravelConfig } from './config.js';
import { HttpClient, type FetchFn } from './lib/http.js';
import { stderrLogger, type Logger } from './lib/logger.js';
import { FRANKFURTER_HOST, FrankfurterProvider } from './providers/frankfurter.js';
import { PHOTON_HOST, PhotonProvider } from './providers/photon.js';
import { TRANSITOUS_HOST, TransitousProvider } from './providers/transitous.js';
import { registerDataSources } from './tools/data-sources.js';
import { registerEvaluateJourneys } from './tools/evaluate-journeys.js';
import { registerExchangeRates } from './tools/exchange-rates.js';
import { registerGeocode } from './tools/geocode.js';
import { registerProximity } from './tools/proximity.js';
import { registerPublicTransport } from './tools/public-transport.js';
import { registerSearchLinks } from './tools/search-links.js';
import type { ToolDeps } from './tools/types.js';

export interface ServerOverrides {
  config?: TravelConfig;
  fetchFn?: FetchFn;
  logger?: Logger;
  now?: () => Date;
}

const INSTRUCTIONS = `Server travel-with-ai: strumenti deterministici per organizzare il viaggio verso una o più mete.
- evaluate_journeys: confronta opzioni multimodali per prezzo, durata, comfort, stress e fattibilità e le classifica per profilo.
- rank_by_proximity: ordina gli alloggi per vicinanza alle mete e filtra per capacità.
- get_exchange_rates / convert_currency: cambi di riferimento.
- search_public_transport: orari di treni, bus e traghetti da open data (se abilitato).
- list_data_sources: dove cercare voli, treni, traghetti e alloggi.
- build_search_links: link già impostati per verificare di persona prezzi e disponibilità.
- geocode_place: coordinate di città, stazioni, porti, aeroporti e monumenti (mai coordinate a memoria).
Il server non prenota e non paga. I prezzi noti si mostrano con la loro fonte; quelli non noti non si stimano: si dà il link dove verificarli.`;

/** Crea il server MCP con tutti i tool registrati. Indipendente dal transport. */
export function createServer(overrides: ServerOverrides = {}): McpServer {
  const config = overrides.config ?? loadConfig();
  const logger = overrides.logger ?? stderrLogger;
  const now = overrides.now ?? (() => new Date());

  const http = new HttpClient({
    allowedHosts: [FRANKFURTER_HOST, TRANSITOUS_HOST, PHOTON_HOST],
    userAgent: userAgent(config),
    timeoutMs: config.timeoutMs,
    ...(overrides.fetchFn ? { fetchFn: overrides.fetchFn } : {}),
  });

  const deps: ToolDeps = {
    logger,
    config,
    now,
    frankfurter: new FrankfurterProvider(http, now),
    transitous: new TransitousProvider(http, config, now),
    photon: new PhotonProvider(http, now),
  };

  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION }, { instructions: INSTRUCTIONS });
  registerEvaluateJourneys(server, deps);
  registerProximity(server, deps);
  registerExchangeRates(server, deps);
  registerPublicTransport(server, deps);
  registerDataSources(server, deps);
  registerSearchLinks(server, deps);
  registerGeocode(server, deps);
  return server;
}
