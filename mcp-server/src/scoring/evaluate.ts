import { ToolError } from '../lib/errors.js';
import { minutesBetween } from '../lib/time.js';
import type { FxRatesT, JourneyT, MoneyT, PartyT, TransportModeT } from '../schemas/common.js';
import { computeComfort, type ComfortReport } from './comfort.js';
import { analyzeConnections, mainLegIndexes, type ConnectionAnalysis } from './connections.js';
import { assessFeasibility, type FeasibilityReport } from './feasibility.js';
import { round } from './geo.js';
import { FREE_MODES, NOVELTY_POINTS } from './rules.js';
import { computeStress, type StressReport } from './stress.js';

export interface PriceSummary {
  total: number | null;
  currency: string;
  complete: boolean;
  /** Indici delle tratte senza prezzo (esclusi i tratti a piedi). */
  missingPriceLegs: number[];
  perTraveller: number | null;
}

export interface JourneyEvaluation {
  journeyId: string;
  label?: string;
  summary: {
    from: string;
    to: string;
    depart: string;
    arrive: string;
    durationMinutes: number;
    legs: number;
    connections: number;
    modes: TransportModeT[];
    providers: string[];
  };
  price: PriceSummary;
  comfort: ComfortReport;
  stress: StressReport;
  feasibility: FeasibilityReport;
  novelty: number;
  connections: ConnectionAnalysis[];
}

/** Converte un importo nella valuta del confronto; senza tasso adatto lancia CURRENCY_MISMATCH con le istruzioni. */
export function convertToCurrency(money: MoneyT, currency: string, fx: FxRatesT | undefined): number {
  if (money.currency === currency) return money.amount;
  const hint = `Chiama get_exchange_rates con base="${currency}" e quotes=["${money.currency}"], poi passa il risultato in fxRates.`;
  if (!fx || fx.base !== currency) {
    throw new ToolError('CURRENCY_MISMATCH', `Un prezzo è in ${money.currency} ma il confronto è in ${currency}. ${hint}`);
  }
  const rate = fx.rates[money.currency];
  if (rate === undefined) {
    throw new ToolError('CURRENCY_MISMATCH', `Manca il tasso ${currency}→${money.currency} in fxRates. ${hint}`);
  }
  return money.amount / rate;
}

function validateLegs(journey: JourneyT): void {
  journey.legs.forEach((leg, i) => {
    if (minutesBetween(leg.depart, leg.arrive) < 0) {
      throw new ToolError(
        'INVALID_INPUT',
        `Opzione "${journey.id}", tratta ${i + 1} (${leg.from.name} → ${leg.to.name}): l'arrivo precede la partenza. Controlla i fusi orari.`,
      );
    }
  });
}

function summarizePrice(journey: JourneyT, party: PartyT, currency: string, fx: FxRatesT | undefined): PriceSummary {
  let total = 0;
  const missingPriceLegs: number[] = [];
  journey.legs.forEach((leg, i) => {
    if (leg.price) total += convertToCurrency(leg.price, currency, fx);
    else if (!FREE_MODES.has(leg.mode)) missingPriceLegs.push(i);
  });
  for (const extra of journey.extraCosts) total += convertToCurrency(extra.amount, currency, fx);

  const complete = missingPriceLegs.length === 0;
  const travellers = party.adults + party.childrenAges.length;
  return {
    total: complete ? round(total) : null,
    currency,
    complete,
    missingPriceLegs,
    perTraveller: complete ? round(total / travellers) : null,
  };
}

function noveltyScore(modes: readonly TransportModeT[]): number {
  const distinct = [...new Set(modes)];
  const unusual = distinct.reduce((sum, m) => sum + (NOVELTY_POINTS[m] ?? 0), 0);
  return round(unusual + 0.5 * Math.max(0, distinct.length - 1), 1);
}

/** Valutazione completa di un'opzione: prezzo, coincidenze, stress, comfort, fattibilità e originalità. */
export function evaluateJourney(
  journey: JourneyT,
  party: PartyT,
  currency: string,
  fx: FxRatesT | undefined,
): JourneyEvaluation {
  validateLegs(journey);
  const connections = analyzeConnections(journey, party);
  const stress = computeStress(journey, party, connections);
  const comfort = computeComfort(journey, connections.length);
  const feasibility = assessFeasibility(journey, connections, stress);

  const main = mainLegIndexes(journey.legs);
  const first = journey.legs[main[0]!]!;
  const last = journey.legs[main[main.length - 1]!]!;
  const modes = journey.legs.map((l) => l.mode);

  return {
    journeyId: journey.id,
    ...(journey.label !== undefined ? { label: journey.label } : {}),
    summary: {
      from: first.from.name,
      to: last.to.name,
      depart: first.depart,
      arrive: last.arrive,
      durationMinutes: minutesBetween(first.depart, last.arrive),
      legs: journey.legs.length,
      connections: connections.length,
      modes: [...new Set(modes)],
      providers: [...new Set(journey.legs.map((l) => l.provider))],
    },
    price: summarizePrice(journey, party, currency, fx),
    comfort,
    stress,
    feasibility,
    novelty: noveltyScore(modes),
    connections,
  };
}
