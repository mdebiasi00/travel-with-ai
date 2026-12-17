import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ToolError } from '../lib/errors.js';
import { runTool } from '../lib/result.js';
import { CurrencyCode } from '../schemas/common.js';
import { round } from '../scoring/geo.js';
import { READ_ONLY_REMOTE, type ToolDeps } from './types.js';

const SOURCE_NOTE =
  'Tassi di riferimento giornalieri di banche centrali (Frankfurter), non quotazioni di mercato: carte e cambiavalute applicano margini e commissioni.';

export function registerExchangeRates(server: McpServer, deps: ToolDeps): void {
  server.registerTool(
    'get_exchange_rates',
    {
      title: 'Tassi di cambio di riferimento',
      description: `Restituisce i tassi di cambio di riferimento più recenti da Frankfurter (gratuito, senza chiave, cache di 6 ore).
Usalo prima di evaluate_journeys quando i prezzi sono in valute diverse: chiama con base = valuta del confronto e passa l'output in fxRates.
Output: { provider, base, date, rates: { VALUTA: unità per 1 base }, missing[], fetchedAt, note }. Se il servizio non risponde, di' che il cambio non è disponibile: non stimarlo.`,
      inputSchema: {
        base: CurrencyCode.describe('Valuta di base, es. "EUR"'),
        quotes: z.array(CurrencyCode).min(1).max(30).describe('Valute di cui ottenere il tasso, es. ["USD", "GBP"]'),
      },
      annotations: READ_ONLY_REMOTE,
    },
    async (args) =>
      runTool('get_exchange_rates', deps.logger, async () => ({
        ...(await deps.frankfurter.latest(args.base, args.quotes)),
        note: SOURCE_NOTE,
      })),
  );

  server.registerTool(
    'convert_currency',
    {
      title: 'Converti un importo',
      description: `Converte un importo da una valuta a un'altra con il tasso di riferimento più recente (Frankfurter). Usalo al posto dei cambi fatti a mente.
Output: { amount, from, to, rate, converted, date, provider, fetchedAt, note }.`,
      inputSchema: {
        amount: z.number().nonnegative().max(1e12).describe('Importo da convertire, in unità decimali'),
        from: CurrencyCode.describe('Valuta di partenza'),
        to: CurrencyCode.describe('Valuta di arrivo'),
      },
      annotations: READ_ONLY_REMOTE,
    },
    async (args) =>
      runTool('convert_currency', deps.logger, async () => {
        const rates = await deps.frankfurter.latest(args.from, [args.to]);
        const rate = args.from === args.to ? 1 : rates.rates[args.to];
        if (rate === undefined) {
          throw new ToolError('UPSTREAM_BAD_RESPONSE', `Frankfurter non fornisce il tasso ${args.from}→${args.to}.`);
        }
        return {
          amount: args.amount,
          from: args.from,
          to: args.to,
          rate,
          converted: round(args.amount * rate, 2),
          date: rates.date,
          provider: rates.provider,
          fetchedAt: rates.fetchedAt,
          note: SOURCE_NOTE,
        };
      }),
  );
}
