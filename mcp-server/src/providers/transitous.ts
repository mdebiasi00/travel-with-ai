import { z } from 'zod';
import type { TravelConfig } from '../config.js';
import { TtlCache } from '../lib/cache.js';
import { ToolError } from '../lib/errors.js';
import type { HttpClient } from '../lib/http.js';
import { toZonedIso } from '../lib/time.js';
import type { CoordinatesT, JourneyT, LegT, TransportModeT } from '../schemas/common.js';

/**
 * Adapter per Transitous (https://transitous.org), routing comunitario su open data GTFS
 * con motore MOTIS 2. Endpoint verificato: GET /api/v6/plan (spec MOTIS v2.11.4).
 *
 * Condizioni d'uso (transitous.org/api): progetto open source e NON commerciale, User-Agent
 * con nome, versione e contatto, servizio "best effort", oltre ~720 richieste /plan al giorno
 * contattare il team, attribuzione visibile a https://transitous.org/sources/ e OpenStreetMap.
 * Restituisce orari, NON prezzi né biglietti.
 */
export const TRANSITOUS_HOST = 'api.transitous.org';
export const TRANSITOUS_ATTRIBUTION =
  'Orari: Transitous (https://transitous.org/sources/) su dati open data e © contributori OpenStreetMap.';
const CACHE_TTL_MS = 10 * 60 * 1000;
const DAILY_PLAN_BUDGET = 700;
/** Stessi limiti di Place.name e Leg.carrier: i risultati devono poter tornare in evaluate_journeys. */
const NAME_MAX = 200;
const CARRIER_MAX = 100;
const PLAN_NOTES = [
  'Orari da open data: prezzi e biglietti NON inclusi, vanno verificati sul sito dell\'operatore.',
  'I cambi tra veicoli diversi sono trattati come biglietti separati, perché il fornitore non indica i biglietti.',
];

export const TRANSITOUS_TRANSIT_MODES = [
  'RAIL',
  'HIGHSPEED_RAIL',
  'LONG_DISTANCE',
  'NIGHT_RAIL',
  'REGIONAL_FAST_RAIL',
  'REGIONAL_RAIL',
  'SUBURBAN',
  'COACH',
  'BUS',
  'FERRY',
  'TRAM',
  'SUBWAY',
] as const;

const MODE_MAP: Record<string, TransportModeT> = {
  WALK: 'walk',
  BIKE: 'bike',
  RENTAL: 'bike',
  CAR: 'car',
  CAR_PARKING: 'car',
  CAR_DROPOFF: 'car',
  ODM: 'taxi',
  RIDE_SHARING: 'rideshare',
  FLEX: 'local_transit',
  TRAM: 'local_transit',
  SUBWAY: 'local_transit',
  METRO: 'local_transit',
  FUNICULAR: 'local_transit',
  AERIAL_LIFT: 'local_transit',
  AREAL_LIFT: 'local_transit',
  CABLE_CAR: 'local_transit',
  SUBURBAN: 'train',
  FERRY: 'ferry',
  AIRPLANE: 'flight',
  BUS: 'bus',
  COACH: 'bus',
  RAIL: 'train',
  HIGHSPEED_RAIL: 'train',
  LONG_DISTANCE: 'train',
  REGIONAL_FAST_RAIL: 'train',
  REGIONAL_RAIL: 'train',
  NIGHT_RAIL: 'night_train',
  OTHER: 'other',
};

const PlaceSchema = z.object({
  name: z.string(),
  lat: z.number(),
  lon: z.number(),
  tz: z.string().optional(),
});

const LegSchema = z.object({
  mode: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  from: PlaceSchema,
  to: PlaceSchema,
  agencyName: z.string().optional(),
  routeShortName: z.string().optional(),
  displayName: z.string().optional(),
  headsign: z.string().optional(),
  interlineWithPreviousLeg: z.boolean().optional(),
  cancelled: z.boolean().optional(),
  realTime: z.boolean().optional(),
});

const ItinerarySchema = z.object({
  duration: z.number(),
  transfers: z.number(),
  legs: z.array(LegSchema).min(1),
});

const PlanResponse = z.object({ itineraries: z.array(ItinerarySchema) });

type ApiLeg = z.infer<typeof LegSchema>;
type ApiItinerary = z.infer<typeof ItinerarySchema>;

export interface PlanQuery {
  from: CoordinatesT;
  to: CoordinatesT;
  fromName?: string | undefined;
  toName?: string | undefined;
  time?: string | undefined;
  arriveBy: boolean;
  maxItineraries: number;
  transitModes?: readonly string[] | undefined;
}

export interface PlanResult {
  provider: 'transitous';
  journeys: JourneyT[];
  cancelledItinerariesSkipped: number;
  attribution: string;
  fetchedAt: string;
  notes: string[];
}

const coordParam = (c: CoordinatesT): string => `${c.lat.toFixed(6)},${c.lon.toFixed(6)}`;

/** Accorcia i testi del fornitore: sono dati esterni e non devono superare i limiti degli schemi. */
const clip = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function buildPlanUrl(query: PlanQuery): URL {
  const url = new URL(`https://${TRANSITOUS_HOST}/api/v6/plan`);
  url.searchParams.set('fromPlace', coordParam(query.from));
  url.searchParams.set('toPlace', coordParam(query.to));
  if (query.time) url.searchParams.set('time', query.time);
  url.searchParams.set('arriveBy', String(query.arriveBy));
  url.searchParams.set('numItineraries', String(query.maxItineraries));
  url.searchParams.set('maxItineraries', String(query.maxItineraries));
  url.searchParams.set('detailedLegs', 'false');
  if (query.transitModes && query.transitModes.length > 0) {
    url.searchParams.set('transitModes', query.transitModes.join(','));
  }
  return url;
}

/** Stesso veicolo (interline) = stesso gruppo di biglietto; altrimenti biglietti separati. */
function ticketGroups(legs: readonly ApiLeg[], itineraryIdx: number): (string | undefined)[] {
  let group = 0;
  return legs.map((leg, i) => {
    if (i > 0 && !leg.interlineWithPreviousLeg) group++;
    const interlined = leg.interlineWithPreviousLeg || legs[i + 1]?.interlineWithPreviousLeg;
    return interlined ? `transitous-${itineraryIdx}-${group}` : undefined;
  });
}

function toLeg(leg: ApiLeg, isFirst: boolean, isLast: boolean, query: PlanQuery, ticketGroup: string | undefined): LegT {
  const fromName = isFirst && query.fromName ? query.fromName : leg.from.name;
  const toName = isLast && query.toName ? query.toName : leg.to.name;
  const carrier = [leg.agencyName, leg.displayName ?? leg.routeShortName].filter(Boolean).join(' ');
  return {
    mode: MODE_MAP[leg.mode] ?? 'other',
    from: { name: clip(fromName, NAME_MAX), coord: { lat: leg.from.lat, lon: leg.from.lon } },
    to: { name: clip(toName, NAME_MAX), coord: { lat: leg.to.lat, lon: leg.to.lon } },
    depart: toZonedIso(leg.startTime, leg.from.tz),
    arrive: toZonedIso(leg.endTime, leg.to.tz ?? leg.from.tz),
    ...(carrier ? { carrier: clip(carrier, CARRIER_MAX) } : {}),
    provider: 'transitous',
    ...(ticketGroup ? { ticketGroup } : {}),
    verified: true,
  };
}

function toJourney(itinerary: ApiItinerary, idx: number, query: PlanQuery): JourneyT {
  const groups = ticketGroups(itinerary.legs, idx);
  const lastIdx = itinerary.legs.length - 1;
  return {
    id: `transitous-${idx + 1}`,
    label: `Trasporto pubblico ${idx + 1} (${itinerary.transfers} cambi)`,
    legs: itinerary.legs.map((leg, i) => toLeg(leg, i === 0, i === lastIdx, query, groups[i])),
    extraCosts: [],
  };
}

export class TransitousProvider {
  private readonly cache = new TtlCache<PlanResult>(CACHE_TTL_MS);
  private windowStart = 0;
  private requestsInWindow = 0;

  constructor(
    private readonly http: HttpClient,
    private readonly config: TravelConfig,
    private readonly now: () => Date = () => new Date(),
    private readonly dailyBudget: number = DAILY_PLAN_BUDGET,
  ) {}

  /** Stato per list_data_sources. */
  status(): { enabled: boolean; configured: boolean } {
    return { enabled: this.config.enableTransitous, configured: Boolean(this.config.contact) };
  }

  private assertUsable(): void {
    if (!this.config.enableTransitous) {
      throw new ToolError(
        'PROVIDER_DISABLED',
        'La ricerca orari Transitous è disattivata: è stata spenta con TRAVEL_ENABLE_TRANSITOUS=0, oppure manca TRAVEL_CONTACT.',
      );
    }
    if (!this.config.contact) {
      throw new ToolError(
        'PROVIDER_NOT_CONFIGURED',
        'Transitous richiede un contatto nello User-Agent: imposta TRAVEL_CONTACT con un\'email o l\'URL del repository del progetto.',
      );
    }
  }

  private consumeBudget(): void {
    const nowMs = this.now().getTime();
    if (nowMs - this.windowStart > 24 * 60 * 60 * 1000) {
      this.windowStart = nowMs;
      this.requestsInWindow = 0;
    }
    if (this.requestsInWindow >= this.dailyBudget) {
      throw new ToolError(
        'RATE_LIMITED',
        `Raggiunto il limite locale di ${this.dailyBudget} ricerche Transitous in 24 ore (politica d'uso del servizio).`,
        true,
      );
    }
    this.requestsInWindow++;
  }

  /** Cerca itinerari con i mezzi pubblici; risultati in cache per 10 minuti. */
  async plan(query: PlanQuery): Promise<PlanResult> {
    this.assertUsable();
    const url = buildPlanUrl(query);
    const cached = this.cache.get(url.search);
    if (cached) return cached;

    this.consumeBudget();
    const parsed = PlanResponse.safeParse(await this.http.getJson(url, 'Transitous'));
    if (!parsed.success) {
      throw new ToolError('UPSTREAM_BAD_RESPONSE', 'Transitous ha restituito un formato inatteso.');
    }

    const itineraries = parsed.data.itineraries.slice(0, query.maxItineraries);
    const journeys = itineraries.flatMap((itinerary, idx) =>
      itinerary.legs.some((leg) => leg.cancelled) ? [] : [toJourney(itinerary, idx, query)],
    );
    const result: PlanResult = {
      provider: 'transitous',
      journeys,
      cancelledItinerariesSkipped: itineraries.length - journeys.length,
      attribution: TRANSITOUS_ATTRIBUTION,
      fetchedAt: this.now().toISOString(),
      notes: PLAN_NOTES,
    };
    this.cache.set(url.search, result);
    return result;
  }
}
