import { formatDuration, minutesBetween, overlapsNight, parseIso } from '../lib/time.js';
import type { JourneyT, PartyT } from '../schemas/common.js';
import { hasYoungChildren, mainLegIndexes, type ConnectionAnalysis } from './connections.js';
import { round } from './geo.js';
import { NIGHT_SEATED_MODES, STRESS_LEVELS, STRESS_MULTIPLIERS, STRESS_POINTS as P, TICKETED_MODES } from './rules.js';

export type StressLevel = (typeof STRESS_LEVELS)[number]['level'];

export interface StressFactor {
  code: string;
  points: number;
  detail: string;
}

export interface StressReport {
  score: number;
  level: StressLevel;
  label: string;
  multiplier: number;
  factors: StressFactor[];
}

export function stressLevel(score: number): { level: StressLevel; label: string } {
  const found = STRESS_LEVELS.find((l) => score <= l.max) ?? STRESS_LEVELS[4];
  return { level: found.level, label: found.label };
}

export function computeStress(journey: JourneyT, party: PartyT, connections: readonly ConnectionAnalysis[]): StressReport {
  const factors: StressFactor[] = [];
  const add = (code: string, points: number, detail: string): void => {
    if (points > 0) factors.push({ code, points: round(points, 1), detail });
  };

  for (const c of connections) {
    switch (c.status) {
      case 'impossible':
        add('connection_impossible', P.connectionImpossible, `Coincidenza a ${c.at}: la tratta successiva parte ${-c.waitMinutes} min prima dell'arrivo.`);
        break;
      case 'critical':
        add('connection_critical', P.connectionCritical, `Coincidenza a ${c.at}: ${formatDuration(c.waitMinutes)} disponibili, ne servono circa ${formatDuration(c.requiredMinutes)}.`);
        break;
      case 'tight':
        add('connection_tight', P.connectionTight, `Coincidenza tirata a ${c.at}: margine di ${formatDuration(c.marginMinutes)}.`);
        break;
      case 'long':
        add('long_wait', P.longWait, `Attesa di ${formatDuration(c.waitMinutes)} a ${c.at}.`);
        break;
      case 'ok':
        break;
    }
    if (c.overnight) add('overnight_layover', P.overnightLayover, `Attesa notturna a ${c.at}: valuta un alloggio vicino.`);
    if (!c.protected && TICKETED_MODES.has(c.fromMode) && TICKETED_MODES.has(c.toMode)) {
      add('self_transfer', P.selfTransfer, `Biglietti separati a ${c.at}: se perdi la coincidenza nessuno ti riprotegge.`);
      if (party.checkedBags > 0 && (c.fromMode === 'flight' || c.toMode === 'flight')) {
        add('self_transfer_bags', P.selfTransferWithBagsFlight, `A ${c.at} devi ritirare e riconsegnare i bagagli.`);
      }
    }
    if (c.hubChange) {
      const km = c.hubDistanceKm !== null ? ` (${c.hubDistanceKm} km in linea d'aria)` : '';
      add('hub_change', P.hubChange, `Cambio di stazione, porto o aeroporto: ${c.at}${km}.`);
    }
    if (c.transferEstimate === 'unknown') {
      add('transfer_unknown', P.transferUnknown, `Tempo di trasferimento a ${c.at} non stimabile: mancano le coordinate.`);
    }
    if (party.pets > 0) add('pets', P.petsPerConnection * party.pets, `Animali da gestire al cambio a ${c.at}.`);
    if (party.bikes > 0) add('bikes', P.bikesPerConnection * party.bikes, `Biciclette da trasferire a ${c.at}.`);
  }

  if (connections.length > 0) {
    add('connections', P.perConnection * connections.length, `${connections.length} cambi in totale.`);
  }

  const legs = journey.legs;
  const main = mainLegIndexes(legs);
  const first = legs[main[0]!]!;
  const last = legs[main[main.length - 1]!]!;
  const totalHours = minutesBetween(first.depart, last.arrive) / 60;
  if (totalHours > P.longJourney.thresholdHours) {
    add(
      'long_journey',
      Math.min(P.longJourney.cap, (totalHours - P.longJourney.thresholdHours) * P.longJourney.pointsPerHour),
      `Viaggio di ${formatDuration(totalHours * 60)} dalla prima partenza all'ultimo arrivo.`,
    );
  }

  const departHour = parseIso(first.depart).localHour;
  if (departHour < P.earlyDeparture.beforeHour) {
    add('early_departure', P.earlyDeparture.points, `Partenza alle ${departHour}:xx (ora locale) da ${first.from.name}.`);
  }
  const arriveHour = parseIso(last.arrive).localHour;
  if (arriveHour >= P.lateArrival.fromHour || arriveHour < P.lateArrival.untilHour) {
    add('late_arrival', P.lateArrival.points, `Arrivo notturno a ${last.to.name}: verifica mezzi e accesso all'alloggio.`);
  }

  for (const leg of legs) {
    const hours = minutesBetween(leg.depart, leg.arrive) / 60;
    if (NIGHT_SEATED_MODES.has(leg.mode) && !leg.sleeper && overlapsNight(leg.depart, leg.arrive, 120)) {
      add('night_seated', P.nightSeated, `Notte in viaggio senza cuccetta: ${leg.from.name} → ${leg.to.name}.`);
    }
    if (leg.mode === 'bus' && hours > P.longBus.hours) {
      add('long_bus', P.longBus.points, `Bus di ${formatDuration(hours * 60)}: ${leg.from.name} → ${leg.to.name}.`);
    }
    if ((leg.mode === 'car' || leg.mode === 'car_relocation') && hours > P.longDrive.hours) {
      add('long_drive', P.longDrive.points, `Guida di ${formatDuration(hours * 60)}: ${leg.from.name} → ${leg.to.name}.`);
    }
    if (!leg.verified) {
      add('unverified_leg', P.unverifiedLeg, `Tratta non verificata da un tool: ${leg.from.name} → ${leg.to.name}.`);
    }
  }

  const multiplier =
    (hasYoungChildren(party) ? STRESS_MULTIPLIERS.youngChildren : 1) *
    (party.reducedMobility ? STRESS_MULTIPLIERS.reducedMobility : 1);
  const raw = factors.reduce((sum, f) => sum + f.points, 0);
  const score = Math.max(0, Math.min(100, Math.round(raw * multiplier)));
  return { score, ...stressLevel(score), multiplier: round(multiplier, 2), factors };
}
