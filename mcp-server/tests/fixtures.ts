import assert from 'node:assert/strict';
import type { FetchFn } from '../src/lib/http.js';
import { Party, type CoordinatesT, type JourneyT, type LegT, type PartyT, type PlaceT } from '../src/schemas/common.js';

/** Confronto parziale: ogni chiave di `expected` deve esistere in `actual` con lo stesso valore. */
export function assertPartial(actual: unknown, expected: unknown, path = '$'): void {
  if (expected !== null && typeof expected === 'object' && !Array.isArray(expected)) {
    assert.ok(actual !== null && typeof actual === 'object', `${path}: atteso un oggetto, trovato ${JSON.stringify(actual)}`);
    for (const [key, value] of Object.entries(expected)) {
      assertPartial((actual as Record<string, unknown>)[key], value, `${path}.${key}`);
    }
    return;
  }
  assert.deepStrictEqual(actual, expected, path);
}

export function assertIncludesAll<T>(actual: readonly T[], expected: readonly T[]): void {
  for (const item of expected) assert.ok(actual.includes(item), `manca ${JSON.stringify(item)} in ${JSON.stringify(actual)}`);
}

/** fetch finto che registra le chiamate. */
export function fakeFetch(handler: (url: URL, init: RequestInit) => Promise<Response> | Response) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fn: FetchFn = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init);
  };
  return { fn, calls };
}

export const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const failIfCalled = (): Response => {
  throw new Error('fetch non doveva essere chiamato');
};

export const COORD = {
  FCO: { lat: 41.8003, lon: 12.2389 },
  ROMA_TERMINI: { lat: 41.9009, lon: 12.5013 },
  MILANO_CENTRALE: { lat: 45.4864, lon: 9.2048 },
  NAPOLI_PORTO: { lat: 40.8384, lon: 14.2593 },
  NAPOLI_CENTRALE: { lat: 40.8529, lon: 14.2727 },
} satisfies Record<string, CoordinatesT>;

export function place(name: string, code?: string, coord?: CoordinatesT): PlaceT {
  return { name, ...(code ? { code } : {}), ...(coord ? { coord } : {}) };
}

type LegInput = Omit<Partial<LegT>, 'from' | 'to'> &
  Pick<LegT, 'mode' | 'depart' | 'arrive'> & { from: PlaceT | string; to: PlaceT | string };

export function leg(input: LegInput): LegT {
  const { from, to, ...rest } = input;
  return {
    provider: 'test',
    verified: true,
    ...rest,
    from: typeof from === 'string' ? place(from) : from,
    to: typeof to === 'string' ? place(to) : to,
  };
}

export function journey(id: string, legs: LegT[], extra: Partial<JourneyT> = {}): JourneyT {
  return { id, legs, extraCosts: [], ...extra };
}

export function party(input: Partial<PartyT> = {}): PartyT {
  return Party.parse({ adults: 2, ...input });
}

export const eur = (amount: number) => ({ amount, currency: 'EUR' });
