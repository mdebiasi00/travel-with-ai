import { minutesBetween, overlapsNight } from '../lib/time.js';
import type { JourneyT, LegT, PartyT, TransportModeT } from '../schemas/common.js';
import { isSameHub, placeDistanceKm, round } from './geo.js';
import {
  ACCESS_MODES,
  BOARDING_MINUTES,
  CONNECTION_THRESHOLDS,
  EXIT_MINUTES,
  HUB_TRANSFER,
  PARTY_TIME_FACTOR,
} from './rules.js';

export type ConnectionStatus = 'impossible' | 'critical' | 'tight' | 'ok' | 'long';

export interface ConnectionAnalysis {
  /** Indice (0-based, in journey.legs) della tratta in arrivo. */
  fromLeg: number;
  /** Indice della tratta in partenza. */
  toLeg: number;
  at: string;
  fromMode: TransportModeT;
  toMode: TransportModeT;
  waitMinutes: number;
  requiredMinutes: number;
  marginMinutes: number;
  status: ConnectionStatus;
  protected: boolean;
  hubChange: boolean;
  hubDistanceKm: number | null;
  transferEstimate: 'same_hub' | 'walk_legs' | 'distance' | 'unknown';
  overnight: boolean;
}

/** Indici delle tratte "principali" (escluse le tratte a piedi di raccordo). */
export function mainLegIndexes(legs: readonly LegT[]): number[] {
  const main = legs.flatMap((leg, i) => (ACCESS_MODES.has(leg.mode) ? [] : [i]));
  return main.length > 0 ? main : legs.map((_, i) => i);
}

/** Prima e ultima tratta principale: definiscono partenza, arrivo e durata del viaggio. */
export function mainEndpoints(journey: JourneyT): { first: LegT; last: LegT } {
  const main = mainLegIndexes(journey.legs);
  return { first: journey.legs[main[0]!]!, last: journey.legs[main[main.length - 1]!]! };
}

/** true se nel gruppo c'è almeno un bambino sotto i 6 anni. */
export function hasYoungChildren(party: PartyT): boolean {
  return party.childrenAges.some((age) => age < PARTY_TIME_FACTOR.youngChildAgeLimit);
}

/** Moltiplicatore dei tempi di coincidenza per mobilità ridotta e bambini piccoli. */
export function partyTimeFactor(party: PartyT): number {
  return (
    (party.reducedMobility ? PARTY_TIME_FACTOR.reducedMobility : 1) *
    (hasYoungChildren(party) ? PARTY_TIME_FACTOR.youngChildren : 1)
  );
}

function boardingMinutes(mode: TransportModeT, isProtected: boolean, hasBags: boolean): number {
  const rule = BOARDING_MINUTES[mode];
  if (isProtected) return rule.protected;
  return hasBags && rule.unprotectedWithBags !== undefined ? rule.unprotectedWithBags : rule.unprotected;
}

function exitMinutes(prev: LegT, next: LegT, isProtected: boolean, hasBags: boolean): number {
  if (prev.mode === 'flight') {
    // Volo → volo sullo stesso biglietto: si resta in area transiti, il tempo è già nel MCT.
    if (isProtected && next.mode === 'flight') return 0;
    return hasBags ? EXIT_MINUTES.flightWithBags : EXIT_MINUTES.flightNoBags;
  }
  if (prev.mode === 'ferry') return EXIT_MINUTES.ferry;
  return 0;
}

interface TransferEstimate {
  minutes: number;
  kind: ConnectionAnalysis['transferEstimate'];
  sameHub: boolean;
  distanceKm: number | null;
}

/** Tempo per spostarsi tra i due nodi: tratte a piedi esplicite, stesso nodo, distanza o valore prudente. */
function estimateTransfer(prev: LegT, next: LegT, accessLegs: readonly LegT[]): TransferEstimate {
  const distanceKm = placeDistanceKm(prev.to, next.from);
  const sameHub = isSameHub(prev.to, next.from);
  if (accessLegs.length > 0) {
    const minutes = accessLegs.reduce((sum, leg) => sum + Math.max(0, minutesBetween(leg.depart, leg.arrive)), 0);
    return { minutes, kind: 'walk_legs', sameHub, distanceKm };
  }
  if (sameHub) return { minutes: 0, kind: 'same_hub', sameHub, distanceKm };
  if (distanceKm !== null) {
    return { minutes: HUB_TRANSFER.baseMinutes + distanceKm * HUB_TRANSFER.minutesPerKm, kind: 'distance', sameHub, distanceKm };
  }
  return { minutes: HUB_TRANSFER.unknownMinutes, kind: 'unknown', sameHub, distanceKm };
}

function classify(waitMinutes: number, requiredMinutes: number): ConnectionStatus {
  if (waitMinutes < 0) return 'impossible';
  if (waitMinutes < requiredMinutes) return 'critical';
  if (waitMinutes < requiredMinutes * CONNECTION_THRESHOLDS.tightFactor) return 'tight';
  if (waitMinutes > CONNECTION_THRESHOLDS.longWaitMinutes) return 'long';
  return 'ok';
}

function analyzeConnection(
  prev: LegT,
  next: LegT,
  accessLegs: readonly LegT[],
  party: PartyT,
  [fromLeg, toLeg]: readonly [number, number],
): ConnectionAnalysis {
  const hasBags = party.checkedBags > 0;
  const isProtected = Boolean(prev.ticketGroup) && prev.ticketGroup === next.ticketGroup;
  const transfer = estimateTransfer(prev, next, accessLegs);
  const waitMinutes = minutesBetween(prev.arrive, next.depart);
  const requiredMinutes = Math.round(
    (exitMinutes(prev, next, isProtected, hasBags) + transfer.minutes + boardingMinutes(next.mode, isProtected, hasBags)) *
      partyTimeFactor(party),
  );
  return {
    fromLeg,
    toLeg,
    at: transfer.sameHub ? prev.to.name : `${prev.to.name} → ${next.from.name}`,
    fromMode: prev.mode,
    toMode: next.mode,
    waitMinutes,
    requiredMinutes,
    marginMinutes: waitMinutes - requiredMinutes,
    status: classify(waitMinutes, requiredMinutes),
    protected: isProtected,
    hubChange: !transfer.sameHub,
    hubDistanceKm: transfer.distanceKm === null ? null : round(transfer.distanceKm, 1),
    transferEstimate: transfer.kind,
    overnight:
      waitMinutes >= CONNECTION_THRESHOLDS.overnightMinWaitMinutes && overlapsNight(prev.arrive, next.depart),
  };
}

/** Analizza ogni cambio tra tratte principali: tempo disponibile, tempo necessario e rischio. */
export function analyzeConnections(journey: JourneyT, party: PartyT): ConnectionAnalysis[] {
  const { legs } = journey;
  const main = mainLegIndexes(legs);
  return main.slice(0, -1).map((i, k) => {
    const j = main[k + 1]!;
    return analyzeConnection(legs[i]!, legs[j]!, legs.slice(i + 1, j), party, [i, j]);
  });
}
