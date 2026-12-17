import { formatDuration, parseIso } from '../lib/time.js';
import type { JourneyT, PartyT } from '../schemas/common.js';
import { mainEndpoints, type ConnectionAnalysis } from './connections.js';
import { STRESS_POINTS } from './rules.js';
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
const HIGH_STRESS = 60;

interface Finding {
  verdict: Verdict;
  reason: string | undefined;
  suggestion: string | undefined;
}

const finding = (verdict: Verdict, reason?: string, suggestion?: string): Finding => ({ verdict, reason, suggestion });
const worse = (a: Verdict, b: Verdict): Verdict => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a);

function timingFindings(c: ConnectionAnalysis): Finding[] {
  if (c.status === 'impossible') {
    return [
      finding(
        'not_feasible',
        `A ${c.at} la tratta successiva parte prima dell'arrivo.`,
        `Scegli una partenza successiva da ${c.at} o una tratta precedente che arrivi prima.`,
      ),
    ];
  }
  if (c.status === 'critical') {
    const times = `${formatDuration(c.waitMinutes)} contro circa ${formatDuration(c.requiredMinutes)}`;
    return [
      c.protected
        ? finding(
            'feasible_with_caveats',
            `Coincidenza a ${c.at} sotto il tempo consigliato (${times}), ma sullo stesso biglietto.`,
            `Il vettore deve riproteggerti se perdi la coincidenza a ${c.at}, ma metti in conto lunghe attese.`,
          )
        : finding(
            'not_recommended',
            `Coincidenza a ${c.at} sotto il tempo consigliato (${times}) e con biglietti separati.`,
            `Lascia almeno ${formatDuration(c.requiredMinutes)} a ${c.at}, oppure cerca un biglietto unico.`,
          ),
    ];
  }
  if (c.status === 'tight' && !c.protected) {
    return [
      finding(
        'feasible_with_caveats',
        `Coincidenza tirata a ${c.at} con biglietti separati (margine ${formatDuration(c.marginMinutes)}).`,
        `Valuta una tariffa flessibile o un'assicurazione per la coincidenza a ${c.at}.`,
      ),
    ];
  }
  return [];
}

function connectionFindings(c: ConnectionAnalysis): Finding[] {
  return [
    ...timingFindings(c),
    ...(c.overnight
      ? [
          finding(
            'feasible_with_caveats',
            `Attesa notturna di ${formatDuration(c.waitMinutes)} a ${c.at}.`,
            `Prenota un alloggio vicino a ${c.at} e aggiungilo agli extraCosts.`,
          ),
        ]
      : []),
    ...(c.transferEstimate === 'unknown'
      ? [finding('feasible_with_caveats', `Trasferimento a ${c.at} non stimato: mancano le coordinate dei due nodi.`)]
      : []),
  ];
}

/** Biglietti "hidden city": con bagaglio da stiva il bagaglio prosegue fino alla destinazione del biglietto. */
function hiddenCityFindings(journey: JourneyT, party: PartyT): Finding[] {
  const hidden = journey.legs.filter((leg) => leg.hiddenCity);
  if (hidden.length === 0) return [];
  const where = hidden.map((leg) => leg.to.name).join(', ');
  return [
    party.checkedBags > 0
      ? finding(
          'not_recommended',
          `Biglietto "hidden city" verso ${where} con bagaglio da stiva: il bagaglio prosegue fino alla destinazione finale del biglietto.`,
          'Con un biglietto hidden city viaggia solo con bagaglio a mano.',
        )
      : finding(
          'feasible_with_caveats',
          `Biglietto "hidden city" verso ${where}: molte compagnie lo vietano nelle condizioni di trasporto e possono annullare il resto della prenotazione.`,
          'Solo andata e solo bagaglio a mano; non associare il programma fedeltà della compagnia.',
        ),
  ];
}

function journeyFindings(journey: JourneyT, stress: StressReport): Finding[] {
  const unverified = journey.legs.filter((leg) => !leg.verified).length;
  const { last } = mainEndpoints(journey);
  const arriveHour = parseIso(last.arrive).localHour;
  const lateArrival =
    arriveHour >= STRESS_POINTS.lateArrival.fromHour || arriveHour < STRESS_POINTS.lateArrival.untilHour;
  return [
    ...(unverified > 0
      ? [
          finding(
            'feasible_with_caveats',
            `${unverified} tratta/e non verificate con un tool di ricerca.`,
            'Verifica orari e prezzi delle tratte non verificate sul sito del fornitore prima di decidere.',
          ),
        ]
      : []),
    ...(lateArrival
      ? [
          finding(
            'feasible',
            undefined,
            `Arrivo notturno a ${last.to.name}: verifica i mezzi notturni o prenota un transfer e il check-in tardivo.`,
          ),
        ]
      : []),
    ...(stress.score > HIGH_STRESS
      ? [finding('feasible_with_caveats', `Livello di stress ${stress.label} (${stress.score}/100).`)]
      : []),
  ];
}

/** Verdetto di fattibilità con motivi e suggerimenti, a partire da coincidenze, tratte e stress. */
export function assessFeasibility(
  journey: JourneyT,
  party: PartyT,
  connections: readonly ConnectionAnalysis[],
  stress: StressReport,
): FeasibilityReport {
  const findings = [
    ...connections.flatMap(connectionFindings),
    ...hiddenCityFindings(journey, party),
    ...journeyFindings(journey, stress),
  ];
  const verdict = findings.reduce<Verdict>((current, f) => worse(current, f.verdict), 'feasible');
  return {
    verdict,
    label: LABELS[verdict],
    reasons: findings.flatMap((f) => (f.reason ? [f.reason] : [])),
    suggestions: findings.flatMap((f) => (f.suggestion ? [f.suggestion] : [])),
  };
}
