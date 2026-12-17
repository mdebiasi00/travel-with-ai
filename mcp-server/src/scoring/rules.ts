import type { TransportModeT } from '../schemas/common.js';

/**
 * Costanti euristiche del modello di stress, comfort e coincidenze.
 * Sono scelte di progetto documentate in docs/adr/0002-modello-stress-fattibilita.md:
 * non sono statistiche. Vanno tarate con dati reali (ritardi, tempi minimi di coincidenza).
 */

/** Minuti necessari per salire sul mezzo successivo (check-in, controlli, imbarco). */
export const BOARDING_MINUTES: Record<
  TransportModeT,
  { protected: number; unprotected: number; unprotectedWithBags?: number }
> = {
  // Volo protetto = stesso biglietto: 60' è un tempo minimo di coincidenza tipico per uno scalo.
  flight: { protected: 60, unprotected: 75, unprotectedWithBags: 105 },
  train: { protected: 5, unprotected: 10 },
  night_train: { protected: 10, unprotected: 15 },
  bus: { protected: 5, unprotected: 10 },
  local_transit: { protected: 2, unprotected: 2 },
  ferry: { protected: 30, unprotected: 45 },
  car: { protected: 30, unprotected: 30 }, // ritiro dell'auto a noleggio
  car_relocation: { protected: 45, unprotected: 45 }, // ritiro con controlli e firma
  rideshare: { protected: 10, unprotected: 10 },
  taxi: { protected: 5, unprotected: 5 },
  transfer: { protected: 5, unprotected: 5 },
  walk: { protected: 0, unprotected: 0 },
  bike: { protected: 5, unprotected: 5 },
  other: { protected: 10, unprotected: 15 },
};

/** Minuti per uscire dal mezzo precedente (sbarco, ritiro bagagli). */
export const EXIT_MINUTES = {
  flightNoBags: 25,
  flightWithBags: 45,
  ferry: 15,
} as const;

/** Stima del trasferimento tra nodi diversi quando non ci sono tratte a piedi esplicite. */
export const HUB_TRANSFER = {
  sameHubKm: 0.5,
  baseMinutes: 15,
  minutesPerKm: 2.5,
  unknownMinutes: 45,
} as const;

export const PARTY_TIME_FACTOR = {
  reducedMobility: 1.25,
  youngChildren: 1.15, // almeno un bambino sotto i 6 anni
  youngChildAgeLimit: 6,
} as const;

/** Soglie per classificare una coincidenza. */
export const CONNECTION_THRESHOLDS = {
  tightFactor: 1.5, // attesa < richiesto × 1,5 → tirata
  longWaitMinutes: 360, // oltre 6 h → attesa lunga
  overnightMinWaitMinutes: 180,
} as const;

/** Punti di stress (0-100 dopo i moltiplicatori). */
export const STRESS_POINTS = {
  connectionImpossible: 40,
  connectionCritical: 25,
  connectionTight: 12,
  longWait: 4,
  overnightLayover: 10,
  selfTransfer: 8,
  selfTransferWithBagsFlight: 5,
  hubChange: 6,
  transferUnknown: 4,
  perConnection: 3,
  petsPerConnection: 3,
  bikesPerConnection: 2,
  longJourney: { thresholdHours: 6, pointsPerHour: 1.5, cap: 20 },
  earlyDeparture: { beforeHour: 6, points: 5 },
  lateArrival: { fromHour: 23, untilHour: 5, points: 6 },
  nightSeated: 8,
  longBus: { hours: 8, points: 5 },
  longDrive: { hours: 4, points: 6 },
  unverifiedLeg: 5,
  hiddenCity: 10,
} as const;

export const STRESS_MULTIPLIERS = {
  youngChildren: 1.15,
  reducedMobility: 1.2,
} as const;

export const STRESS_LEVELS = [
  { max: 20, level: 'low', label: 'basso' },
  { max: 40, level: 'moderate', label: 'moderato' },
  { max: 60, level: 'high', label: 'alto' },
  { max: 80, level: 'very_high', label: 'molto alto' },
  { max: 100, level: 'extreme', label: 'estremo' },
] as const;

/** Comfort di base per mezzo (0-100), corretto da classe e cuccetta. */
export const COMFORT_BASE: Record<TransportModeT, number> = {
  flight: 55,
  train: 75,
  night_train: 60,
  bus: 40,
  local_transit: 50,
  ferry: 60,
  car: 60,
  car_relocation: 55,
  rideshare: 45,
  taxi: 70,
  transfer: 70,
  walk: 50,
  bike: 35,
  other: 50,
};

export const COMFORT_SLEEPER = { night_train: 72, ferry: 70 } as const;
export const COMFORT_CLASS_ADJUST = { basic: -10, standard: 0, premium: 12, luxury: 22 } as const;
export const COMFORT_PER_CONNECTION = 4;

/** Mezzi "insoliti" e quanto pesano nel punteggio di originalità. */
export const NOVELTY_POINTS: Partial<Record<TransportModeT, number>> = {
  ferry: 1,
  night_train: 1.5,
  car_relocation: 2,
  rideshare: 1,
  bike: 1.5,
  other: 1,
};

/** Mezzi con biglietto: tra due di questi un cambio senza biglietto unico è un self-transfer. */
export const TICKETED_MODES: ReadonlySet<TransportModeT> = new Set([
  'flight',
  'train',
  'night_train',
  'bus',
  'ferry',
  'rideshare',
]);

/** Tratte di raccordo assorbite nella coincidenza (non contano come cambio). */
export const ACCESS_MODES: ReadonlySet<TransportModeT> = new Set(['walk']);

/** Mezzi su cui si passa la notte seduti se non c'è cuccetta. */
export const NIGHT_SEATED_MODES: ReadonlySet<TransportModeT> = new Set([
  'train',
  'night_train',
  'bus',
  'ferry',
  'car',
  'car_relocation',
  'rideshare',
]);

export const FREE_MODES: ReadonlySet<TransportModeT> = new Set(['walk']);
