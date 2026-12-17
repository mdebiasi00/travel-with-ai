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

export function hasYoungChildren(party: PartyT): boolean {
  return party.childrenAges.some((age) => age < PARTY_TIME_FACTOR.youngChildAgeLimit);
}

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

export function analyzeConnections(journey: JourneyT, party: PartyT): ConnectionAnalysis[] {
  const legs = journey.legs;
  const main = mainLegIndexes(legs);
  const hasBags = party.checkedBags > 0;
  const factor = partyTimeFactor(party);
  const result: ConnectionAnalysis[] = [];

  for (let k = 0; k < main.length - 1; k++) {
    const i = main[k]!;
    const j = main[k + 1]!;
    const prev = legs[i]!;
    const next = legs[j]!;
    const accessLegs = legs.slice(i + 1, j);

    const waitMinutes = minutesBetween(prev.arrive, next.depart);
    const isProtected = Boolean(prev.ticketGroup) && prev.ticketGroup === next.ticketGroup;
    const distanceKm = placeDistanceKm(prev.to, next.from);
    const sameHub = isSameHub(prev.to, next.from);

    let transferMinutes: number;
    let transferEstimate: ConnectionAnalysis['transferEstimate'];
    if (accessLegs.length > 0) {
      transferMinutes = accessLegs.reduce((sum, leg) => sum + Math.max(0, minutesBetween(leg.depart, leg.arrive)), 0);
      transferEstimate = 'walk_legs';
    } else if (sameHub) {
      transferMinutes = 0;
      transferEstimate = 'same_hub';
    } else if (distanceKm !== null) {
      transferMinutes = HUB_TRANSFER.baseMinutes + distanceKm * HUB_TRANSFER.minutesPerKm;
      transferEstimate = 'distance';
    } else {
      transferMinutes = HUB_TRANSFER.unknownMinutes;
      transferEstimate = 'unknown';
    }

    const requiredMinutes = Math.round(
      (exitMinutes(prev, next, isProtected, hasBags) + transferMinutes + boardingMinutes(next.mode, isProtected, hasBags)) *
        factor,
    );

    let status: ConnectionStatus;
    if (waitMinutes < 0) status = 'impossible';
    else if (waitMinutes < requiredMinutes) status = 'critical';
    else if (waitMinutes < requiredMinutes * CONNECTION_THRESHOLDS.tightFactor) status = 'tight';
    else if (waitMinutes > CONNECTION_THRESHOLDS.longWaitMinutes) status = 'long';
    else status = 'ok';

    result.push({
      fromLeg: i,
      toLeg: j,
      at: sameHub ? prev.to.name : `${prev.to.name} → ${next.from.name}`,
      fromMode: prev.mode,
      toMode: next.mode,
      waitMinutes,
      requiredMinutes,
      marginMinutes: waitMinutes - requiredMinutes,
      status,
      protected: isProtected,
      hubChange: !sameHub,
      hubDistanceKm: distanceKm === null ? null : round(distanceKm, 1),
      transferEstimate,
      overnight:
        waitMinutes >= CONNECTION_THRESHOLDS.overnightMinWaitMinutes && overlapsNight(prev.arrive, next.depart),
    });
  }
  return result;
}
