import { formatDuration, parseIso } from '../lib/time.js';
import type { JourneyT } from '../schemas/common.js';
import type { ConnectionAnalysis } from './connections.js';
import type { StressReport } from './stress.js';

export type Verdict = 'feasible' | 'feasible_with_caveats' | 'not_recommended' | 'not_feasible';

export interface FeasibilityReport {
  verdict: Verdict;
  label: string;
  reasons: string[];
  suggestions: string[];
}

const ORDER: Verdict[] = ['feasible', 'feasible_with_caveats', 'not_recommended', 'not_feasible'];
const LABELS: Record<Verdict, string> = {
  feasible: 'fattibile',
  feasible_with_caveats: 'fattibile con riserva',
  not_recommended: 'sconsigliato',
  not_feasible: 'non fattibile',
};

export function assessFeasibility(
  journey: JourneyT,
  connections: readonly ConnectionAnalysis[],
  stress: StressReport,
): FeasibilityReport {
  let verdict: Verdict = 'feasible';
  const reasons: string[] = [];
  const suggestions: string[] = [];
  const raise = (to: Verdict): void => {
    if (ORDER.indexOf(to) > ORDER.indexOf(verdict)) verdict = to;
  };

  for (const c of connections) {
    if (c.status === 'impossible') {
      raise('not_feasible');
      reasons.push(`A ${c.at} la tratta successiva parte prima dell'arrivo.`);
      suggestions.push(`Scegli una partenza successiva da ${c.at} o una tratta precedente che arrivi prima.`);
    } else if (c.status === 'critical') {
      raise(c.protected ? 'feasible_with_caveats' : 'not_recommended');
      reasons.push(
        `Coincidenza a ${c.at} sotto il tempo consigliato (${formatDuration(c.waitMinutes)} contro circa ${formatDuration(c.requiredMinutes)})${c.protected ? ', ma sullo stesso biglietto' : ' e con biglietti separati'}.`,
      );
      suggestions.push(
        c.protected
          ? `Il vettore deve riproteggerti se perdi la coincidenza a ${c.at}, ma metti in conto lunghe attese.`
          : `Lascia almeno ${formatDuration(c.requiredMinutes)} a ${c.at}, oppure cerca un biglietto unico.`,
      );
    } else if (c.status === 'tight' && !c.protected) {
      raise('feasible_with_caveats');
      reasons.push(`Coincidenza tirata a ${c.at} con biglietti separati (margine ${formatDuration(c.marginMinutes)}).`);
      suggestions.push(`Valuta una tariffa flessibile o un'assicurazione per la coincidenza a ${c.at}.`);
    }
    if (c.overnight) {
      raise('feasible_with_caveats');
      reasons.push(`Attesa notturna di ${formatDuration(c.waitMinutes)} a ${c.at}.`);
      suggestions.push(`Prenota un alloggio vicino a ${c.at} e aggiungilo agli extraCosts.`);
    }
    if (c.transferEstimate === 'unknown') {
      raise('feasible_with_caveats');
      reasons.push(`Trasferimento a ${c.at} non stimato: mancano le coordinate dei due nodi.`);
    }
  }

  const unverified = journey.legs.filter((leg) => !leg.verified);
  if (unverified.length > 0) {
    raise('feasible_with_caveats');
    reasons.push(`${unverified.length} tratta/e non verificate con un tool di ricerca.`);
    suggestions.push('Verifica orari e prezzi delle tratte non verificate sul sito del fornitore prima di decidere.');
  }

  const lastLeg = journey.legs[journey.legs.length - 1]!;
  const arriveHour = parseIso(lastLeg.arrive).localHour;
  if (arriveHour >= 23 || arriveHour < 5) {
    suggestions.push(`Arrivo notturno a ${lastLeg.to.name}: verifica i mezzi notturni o prenota un transfer e il check-in tardivo.`);
  }

  if (stress.score > 60) {
    raise('feasible_with_caveats');
    reasons.push(`Livello di stress ${stress.label} (${stress.score}/100).`);
  }

  return { verdict, label: LABELS[verdict], reasons, suggestions };
}
