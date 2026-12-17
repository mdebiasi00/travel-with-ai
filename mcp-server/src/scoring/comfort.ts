import { minutesBetween } from '../lib/time.js';
import type { JourneyT, LegT } from '../schemas/common.js';
import { COMFORT_BASE, COMFORT_CLASS_ADJUST, COMFORT_PER_CONNECTION, COMFORT_SLEEPER } from './rules.js';

export interface ComfortReport {
  score: number;
  label: 'alto' | 'medio' | 'basso';
}

function legComfort(leg: LegT): number {
  let base = COMFORT_BASE[leg.mode];
  if (leg.sleeper && (leg.mode === 'night_train' || leg.mode === 'ferry')) base = COMFORT_SLEEPER[leg.mode];
  return base + (leg.comfortClass ? COMFORT_CLASS_ADJUST[leg.comfortClass] : 0);
}

/** Media del comfort delle tratte pesata sulla durata, meno una penalità per ogni cambio. */
export function computeComfort(journey: JourneyT, connectionCount: number): ComfortReport {
  let weighted = 0;
  let totalWeight = 0;
  for (const leg of journey.legs) {
    const weight = Math.max(1, minutesBetween(leg.depart, leg.arrive));
    weighted += legComfort(leg) * weight;
    totalWeight += weight;
  }
  const raw = weighted / totalWeight - COMFORT_PER_CONNECTION * connectionCount;
  const score = Math.max(0, Math.min(100, Math.round(raw)));
  const label = score >= 70 ? 'alto' : score >= 50 ? 'medio' : 'basso';
  return { score, label };
}
