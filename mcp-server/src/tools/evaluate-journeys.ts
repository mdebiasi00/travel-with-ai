import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ToolError } from '../lib/errors.js';
import { runTool } from '../lib/result.js';
import { CurrencyCode, FxRates, Journey, Party } from '../schemas/common.js';
import { evaluateJourney } from '../scoring/evaluate.js';
import { PROFILE_NAMES, PROFILES, paretoOptimal, rankForProfile, Weights } from '../scoring/rank.js';
import { READ_ONLY_LOCAL, type ToolDeps } from './types.js';

const DESCRIPTION = `Valuta e confronta opzioni di viaggio complete, anche multimodali (es. volo + traghetto + bus).

Per ogni opzione calcola: prezzo totale nella valuta scelta e per persona, durata, analisi di ogni coincidenza (tempo disponibile contro tempo necessario, biglietti separati, cambio di stazione/aeroporto/porto, attese notturne), stress 0-100 con i fattori che lo causano, comfort 0-100, verdetto di fattibilità (fattibile, fattibile con riserva, sconsigliato, non fattibile) con motivi e suggerimenti, originalità dei mezzi.
Poi stila le classifiche per profilo: cheapest (più economica), balanced (via di mezzo), comfort (più comoda), premium (fascia alta, prezzo ignorato), fastest, low_stress, adventurous. Indica anche le opzioni Pareto-ottimali su prezzo, durata e stress.

Regole:
- Usalo sempre al posto di somme, confronti o giudizi di stress fatti a mente.
- Le tratte devono venire dai tool di ricerca (Kiwi, Ferryhopper, search_public_transport, ...). Non inventare orari o prezzi. Se una tratta è un'ipotesi, metti verified=false.
- Prezzi in valute diverse: prima chiama get_exchange_rates con base = currency e passa il risultato in fxRates.
- Gli orari devono avere l'offset del luogo: serve a riconoscere partenze all'alba e arrivi notturni.
Calcolo locale e deterministico: nessuna chiamata esterna, nessun costo. Stress e comfort sono euristiche documentate (ADR 0002), non statistiche.
Output: { evaluatedAt, currency, journeys[], rankings[], paretoOptimal[], notes[] }.`;

const EvaluateInput = z.object({
  party: Party,
  currency: CurrencyCode.describe('Valuta in cui confrontare i prezzi, es. "EUR"'),
  fxRates: FxRates.optional().describe(
    'Necessario solo se qualche prezzo è in un\'altra valuta: output di get_exchange_rates con base = currency',
  ),
  journeys: z.array(Journey).min(1).max(30).describe('Opzioni da valutare (da 1 a 30), con id univoci'),
  profiles: z
    .array(z.enum(PROFILE_NAMES))
    .min(1)
    .optional()
    .describe('Profili per cui stilare la classifica. Se omesso: tutti.'),
  customWeights: Weights.optional().describe('Profilo personalizzato aggiuntivo, se l\'utente ha priorità particolari'),
});

type EvaluateArgs = z.infer<typeof EvaluateInput>;

const NOTES = [
  'Prezzi indicativi: riportano fornitore e momento della rilevazione e vanno riconfermati sul sito del fornitore prima di prenotare.',
  'Stress, comfort e tempi di coincidenza sono stime euristiche (ADR 0002), non probabilità statistiche.',
];

/** Valuta tutte le opzioni e stila le classifiche per i profili richiesti. */
export function evaluateAll(args: EvaluateArgs, now: Date): Record<string, unknown> {
  const duplicate = args.journeys.find((j, i) => args.journeys.findIndex((other) => other.id === j.id) !== i);
  if (duplicate) throw new ToolError('INVALID_INPUT', `Id di opzione duplicato: "${duplicate.id}".`);

  const evaluations = args.journeys.map((j) => evaluateJourney(j, args.party, args.currency, args.fxRates));
  const rankings = [
    ...(args.profiles ?? PROFILE_NAMES).map((name) =>
      rankForProfile(evaluations, name, PROFILES[name].label, PROFILES[name].weights),
    ),
    ...(args.customWeights ? [rankForProfile(evaluations, 'custom', 'Personalizzato', args.customWeights)] : []),
  ];
  return {
    evaluatedAt: now.toISOString(),
    currency: args.currency,
    journeys: evaluations,
    rankings,
    paretoOptimal: paretoOptimal(evaluations),
    notes: NOTES,
  };
}

/** Registra il tool evaluate_journeys. */
export function registerEvaluateJourneys(server: McpServer, deps: ToolDeps): void {
  server.registerTool(
    'evaluate_journeys',
    {
      title: 'Valuta e classifica opzioni di viaggio',
      description: DESCRIPTION,
      inputSchema: EvaluateInput.shape,
      annotations: READ_ONLY_LOCAL,
    },
    async (args) => runTool('evaluate_journeys', deps.logger, () => evaluateAll(args, deps.now())),
  );
}
