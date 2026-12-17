import { z } from 'zod';
import { DailyBudget } from '../lib/budget.js';
import { TtlCache } from '../lib/cache.js';
import { ToolError } from '../lib/errors.js';
import type { HttpClient } from '../lib/http.js';
import type { CoordinatesT } from '../schemas/common.js';

/**
 * Adapter per Photon (https://photon.komoot.io), geocoder di komoot su dati OpenStreetMap.
 * Gratuito e senza chiave, con uso "equo": cache di 7 giorni e limite locale giornaliero.
 * Risposta GeoJSON verificata il 17/12/2026: features[].geometry.coordinates = [lon, lat].
 * Lingue supportate: default (nomi locali), en, de, fr.
 */
export const PHOTON_HOST = 'photon.komoot.io';
export const PHOTON_ATTRIBUTION = 'Geocodifica: Photon di komoot su dati © contributori OpenStreetMap (ODbL).';
export const PHOTON_LANGUAGES = ['default', 'en', 'de', 'fr'] as const;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DAILY_LIMIT = 1000;

const FeatureSchema = z.object({
  geometry: z.object({ coordinates: z.array(z.number()).min(2) }),
  properties: z.object({
    name: z.string().optional(),
    osm_key: z.string().optional(),
    osm_value: z.string().optional(),
    street: z.string().optional(),
    housenumber: z.string().optional(),
    postcode: z.string().optional(),
    city: z.string().optional(),
    county: z.string().optional(),
    state: z.string().optional(),
    country: z.string().optional(),
    countrycode: z.string().optional(),
  }),
});

const PhotonResponse = z.object({ features: z.array(FeatureSchema) });

export interface GeocodeQuery {
  query: string;
  limit: number;
  lang: (typeof PHOTON_LANGUAGES)[number];
  near?: CoordinatesT | undefined;
}

export interface GeocodeCandidate {
  name: string;
  kind: string;
  address: string;
  countryCode: string | null;
  coord: CoordinatesT;
}

export interface GeocodeResult {
  provider: 'photon';
  candidates: GeocodeCandidate[];
  attribution: string;
  fetchedAt: string;
}

function toCandidate(feature: z.infer<typeof FeatureSchema>): GeocodeCandidate {
  const p = feature.properties;
  const [lon, lat] = feature.geometry.coordinates as [number, number];
  const street = [p.street, p.housenumber].filter(Boolean).join(' ');
  const address = [street, p.postcode, p.city, p.county, p.state, p.country].filter(Boolean).join(', ');
  return {
    name: p.name ?? (street || p.city || address || 'senza nome'),
    kind: [p.osm_key, p.osm_value].filter(Boolean).join(':') || 'sconosciuto',
    address,
    countryCode: p.countrycode ?? null,
    coord: { lat, lon },
  };
}

export class PhotonProvider {
  private readonly cache = new TtlCache<GeocodeResult>(CACHE_TTL_MS, 1000);
  private readonly budget: DailyBudget;

  constructor(
    private readonly http: HttpClient,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.budget = new DailyBudget('Photon', DAILY_LIMIT, now);
  }

  /** Cerca un luogo per nome e restituisce i candidati con coordinate. */
  async search(query: GeocodeQuery): Promise<GeocodeResult> {
    const url = new URL(`https://${PHOTON_HOST}/api/`);
    url.searchParams.set('q', query.query);
    url.searchParams.set('limit', String(query.limit));
    if (query.lang !== 'default') url.searchParams.set('lang', query.lang);
    if (query.near) {
      url.searchParams.set('lat', query.near.lat.toFixed(5));
      url.searchParams.set('lon', query.near.lon.toFixed(5));
    }
    const cached = this.cache.get(url.search);
    if (cached) return cached;

    this.budget.consume();
    const parsed = PhotonResponse.safeParse(await this.http.getJson(url, 'Photon'));
    if (!parsed.success) throw new ToolError('UPSTREAM_BAD_RESPONSE', 'Photon ha restituito un formato inatteso.');

    const result: GeocodeResult = {
      provider: 'photon',
      candidates: parsed.data.features.map(toCandidate),
      attribution: PHOTON_ATTRIBUTION,
      fetchedAt: this.now().toISOString(),
    };
    this.cache.set(url.search, result);
    return result;
  }
}
