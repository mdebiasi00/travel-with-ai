import { formatDuration, minutesBetween, overlapsNight, parseIso } from '../lib/time.js';
import type { JourneyT, LegT, PartyT } from '../schemas/common.js';
import { hasYoungChildren, mainEndpoints, type ConnectionAnalysis } from './connections.js';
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

/** Converte un punteggio 0-100 nel livello di stress e nella sua etichetta italiana. */
export function stressLevel(score: number): { level: StressLevel; label: string } {
  const found = STRESS_LEVELS.find((l) => score <= l.max) ?? STRESS_LEVELS[4];
  return { level: found.level, label: found.label };
}

/** Un fattore di stress, oppure nessuno se i punti sono zero. */
const factor = (code: string, points: number, detail: string): StressFactor[] =>
  points > 0 ? [{ code, points: round(points, 1), detail }] : [];

/** Ora locale "HH:MM" scritta nella stringa ISO. */
const localTime = (iso: string): string => iso.slice(11, 16);

function statusFactors(c: ConnectionAnalysis): StressFactor[] {
  switch (c.status) {
    case 'impossible':
      return factor('connection_impossible', P.connectionImpossible, `Coincidenza a ${c.at}: la tratta successiva parte ${-c.waitMinutes} min prima dell'arrivo.`);
    case 'critical':
      return factor('connection_critical', P.connectionCritical, `Coincidenza a ${c.at}: ${formatDuration(c.waitMinutes)} disponibili, ne servono circa ${formatDuration(c.requiredMinutes)}.`);
    case 'tight':
      return factor('connection_tight', P.connectionTight, `Coincidenza tirata a ${c.at}: margine di ${formatDuration(c.marginMinutes)}.`);
    case 'long':
      return factor('long_wait', P.longWait, `Attesa di ${formatDuration(c.waitMinutes)} a ${c.at}.`);
    case 'ok':
      return [];
  }
}

function connectionFactors(c: ConnectionAnalysis, party: PartyT): StressFactor[] {
  const selfTransfer = !c.protected && TICKETED_MODES.has(c.fromMode) && TICKETED_MODES.has(c.toMode);
  const bagsAtAirport = party.checkedBags > 0 && (c.fromMode === 'flight' || c.toMode === 'flight');
  const km = c.hubDistanceKm !== null ? ` (${c.hubDistanceKm} km in linea d'aria)` : '';
  return [
    ...statusFactors(c),
    ...(c.overnight ? factor('overnight_layover', P.overnightLayover, `Attesa notturna a ${c.at}: valuta un alloggio vicino.`) : []),
    ...(selfTransfer ? factor('self_transfer', P.selfTransfer, `Biglietti separati a ${c.at}: se perdi la coincidenza nessuno ti riprotegge.`) : []),
    ...(selfTransfer && bagsAtAirport ? factor('self_transfer_bags', P.selfTransferWithBagsFlight, `A ${c.at} devi ritirare e riconsegnare i bagagli.`) : []),
    ...(c.hubChange ? factor('hub_change', P.hubChange, `Cambio di stazione, porto o aeroporto: ${c.at}${km}.`) : []),
    ...(c.transferEstimate === 'unknown' ? factor('transfer_unknown', P.transferUnknown, `Tempo di trasferimento a ${c.at} non stimabile: mancano le coordinate.`) : []),
    ...factor('pets', P.petsPerConnection * party.pets, `Animali da gestire al cambio a ${c.at}.`),
    ...factor('bikes', P.bikesPerConnection * party.bikes, `Biciclette da trasferire a ${c.at}.`),
  ];
}

function journeyFactors(journey: JourneyT, connectionCount: number): StressFactor[] {
  const { first, last } = mainEndpoints(journey);
  const totalHours = minutesBetween(first.depart, last.arrive) / 60;
  const extraHours = totalHours - P.longJourney.thresholdHours;
  const arriveHour = parseIso(last.arrive).localHour;
  const lateArrival = arriveHour >= P.lateArrival.fromHour || arriveHour < P.lateArrival.untilHour;
  return [
    ...factor('connections', P.perConnection * connectionCount, `${connectionCount} cambi in totale.`),
    ...(extraHours > 0
      ? factor('long_journey', Math.min(P.longJourney.cap, extraHours * P.longJourney.pointsPerHour), `Viaggio di ${formatDuration(totalHours * 60)} dalla prima partenza all'ultimo arrivo.`)
      : []),
    ...(parseIso(first.depart).localHour < P.earlyDeparture.beforeHour
      ? factor('early_departure', P.earlyDeparture.points, `Partenza alle ${localTime(first.depart)} (ora locale) da ${first.from.name}.`)
      : []),
    ...(lateArrival ? factor('late_arrival', P.lateArrival.points, `Arrivo alle ${localTime(last.arrive)} a ${last.to.name}: verifica mezzi e accesso all'alloggio.`) : []),
  ];
}

function legFactors(leg: LegT): StressFactor[] {
  const hours = minutesBetween(leg.depart, leg.arrive) / 60;
  const route = `${leg.from.name} → ${leg.to.name}`;
  const nightSeated = NIGHT_SEATED_MODES.has(leg.mode) && !leg.sleeper && overlapsNight(leg.depart, leg.arrive, 120);
  const longDrive = (leg.mode === 'car' || leg.mode === 'car_relocation') && hours > P.longDrive.hours;
  return [
    ...(nightSeated ? factor('night_seated', P.nightSeated, `Notte in viaggio senza cuccetta: ${route}.`) : []),
    ...(leg.mode === 'bus' && hours > P.longBus.hours ? factor('long_bus', P.longBus.points, `Bus di ${formatDuration(hours * 60)}: ${route}.`) : []),
    ...(longDrive ? factor('long_drive', P.longDrive.points, `Guida di ${formatDuration(hours * 60)}: ${route}.`) : []),
    ...(leg.verified ? [] : factor('unverified_leg', P.unverifiedLeg, `Tratta non verificata da un tool: ${route}.`)),
    ...(leg.hiddenCity
      ? factor('hidden_city', P.hiddenCity, `Biglietto "hidden city": scendi a ${leg.to.name} prima della destinazione finale del biglietto.`)
      : []),
  ];
}

/** Stress 0-100 di un'opzione, con i fattori che lo determinano (regole in ADR 0002). */
export function computeStress(journey: JourneyT, party: PartyT, connections: readonly ConnectionAnalysis[]): StressReport {
  const factors = [
    ...connections.flatMap((c) => connectionFactors(c, party)),
    ...journeyFactors(journey, connections.length),
    ...journey.legs.flatMap(legFactors),
  ];
  const multiplier =
    (hasYoungChildren(party) ? STRESS_MULTIPLIERS.youngChildren : 1) *
    (party.reducedMobility ? STRESS_MULTIPLIERS.reducedMobility : 1);
  const raw = factors.reduce((sum, f) => sum + f.points, 0);
  const score = Math.max(0, Math.min(100, Math.round(raw * multiplier)));
  return { score, ...stressLevel(score), multiplier: round(multiplier, 2), factors };
}
