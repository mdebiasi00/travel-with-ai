import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { TravelConfig } from '../src/config.js';
import { HttpClient, type FetchFn } from '../src/lib/http.js';
import { FrankfurterProvider } from '../src/providers/frankfurter.js';
import { TransitousProvider } from '../src/providers/transitous.js';
import { assertPartial, failIfCalled, fakeFetch, jsonResponse } from './fixtures.js';

const config = (over: Partial<TravelConfig> = {}): TravelConfig => ({
  contact: 'dev@example.test',
  enableTransitous: true,
  timeoutMs: 5000,
  ...over,
});

const client = (fetchFn: FetchFn): HttpClient =>
  new HttpClient({
    allowedHosts: ['api.frankfurter.dev', 'api.transitous.org'],
    userAgent: 'travel-with-ai/test (+dev@example.test)',
    fetchFn,
  });

const URL_FX = new URL('https://api.frankfurter.dev/v2/rates');

describe('HttpClient', () => {
  it('rifiuta host fuori allowlist e URL non https, senza chiamare la rete', async () => {
    const f = fakeFetch(failIfCalled);
    const http = client(f.fn);
    await assert.rejects(http.getJson(new URL('https://evil.example/x'), 'Test'), { code: 'HOST_NOT_ALLOWED' });
    await assert.rejects(http.getJson(new URL('http://api.frankfurter.dev/v2/rates'), 'Test'), { code: 'HOST_NOT_ALLOWED' });
    assert.equal(f.calls.length, 0);
  });

  it('mappa timeout, rete, 429 e 5xx in errori ritentabili; 4xx no', async () => {
    const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' });
    const cases: [() => Response, object][] = [
      [() => { throw timeout; }, { code: 'UPSTREAM_TIMEOUT', retryable: true }],
      [() => { throw new TypeError('fetch failed'); }, { code: 'UPSTREAM_UNAVAILABLE', retryable: true }],
      [() => jsonResponse({}, 429), { code: 'RATE_LIMITED', retryable: true }],
      [() => jsonResponse({}, 503), { code: 'UPSTREAM_ERROR', retryable: true }],
      [() => jsonResponse({ status: 422 }, 422), { code: 'UPSTREAM_ERROR', retryable: false }],
    ];
    for (const [handler, expected] of cases) {
      await assert.rejects(client(fakeFetch(handler).fn).getJson(URL_FX, 'X'), expected);
    }
  });
});

describe('FrankfurterProvider', () => {
  it('legge /v2/rates, riporta le valute mancanti e usa la cache', async () => {
    const f = fakeFetch(() =>
      jsonResponse([
        { date: '2026-12-17', base: 'EUR', quote: 'GBP', rate: 0.83738 },
        { date: '2026-12-17', base: 'EUR', quote: 'USD', rate: 1.0718 },
      ]),
    );
    const fx = new FrankfurterProvider(client(f.fn), () => new Date('2026-12-17T10:00:00Z'));
    const r = await fx.latest('EUR', ['USD', 'GBP', 'XYZ']);
    assertPartial(r, { base: 'EUR', date: '2026-12-17', rates: { USD: 1.0718, GBP: 0.83738 }, missing: ['XYZ'] });
    assert.equal(f.calls[0]!.url.pathname, '/v2/rates');
    assert.equal(f.calls[0]!.url.searchParams.get('quotes'), 'GBP,USD,XYZ');
    await fx.latest('EUR', ['USD', 'GBP', 'XYZ']);
    assert.equal(f.calls.length, 1, 'la seconda richiesta deve usare la cache');
  });

  it('segnala una risposta con formato inatteso', async () => {
    const fx = new FrankfurterProvider(client(fakeFetch(() => jsonResponse({ rates: {} })).fn));
    await assert.rejects(fx.latest('EUR', ['USD']), { code: 'UPSTREAM_BAD_RESPONSE' });
  });
});

const PLAN_RESPONSE = {
  itineraries: [
    {
      duration: 12600,
      startTime: '2027-03-01T07:00:00Z',
      endTime: '2027-03-01T10:30:00Z',
      transfers: 1,
      legs: [
        {
          mode: 'HIGHSPEED_RAIL',
          startTime: '2027-03-01T07:00:00Z',
          endTime: '2027-03-01T09:10:00Z',
          from: { name: 'Milano Centrale', lat: 45.4864, lon: 9.2048, tz: 'Europe/Rome' },
          to: { name: 'Firenze S.M.N.', lat: 43.7764, lon: 11.2479, tz: 'Europe/Rome' },
          agencyName: 'Trenitalia',
          displayName: 'FR 9519',
        },
        {
          mode: 'WALK',
          startTime: '2027-03-01T09:10:00Z',
          endTime: '2027-03-01T09:15:00Z',
          from: { name: 'Firenze S.M.N.', lat: 43.7764, lon: 11.2479, tz: 'Europe/Rome' },
          to: { name: 'Firenze Autostazione', lat: 43.7761, lon: 11.2468, tz: 'Europe/Rome' },
        },
        {
          mode: 'COACH',
          startTime: '2027-03-01T09:40:00Z',
          endTime: '2027-03-01T10:30:00Z',
          from: { name: 'Firenze Autostazione', lat: 43.7761, lon: 11.2468, tz: 'Europe/Rome' },
          to: { name: 'Siena', lat: 43.3186, lon: 11.3306, tz: 'Europe/Rome' },
          agencyName: 'Autolinee Toscane',
        },
      ],
    },
    {
      duration: 9000,
      startTime: '2027-03-01T08:00:00Z',
      endTime: '2027-03-01T10:30:00Z',
      transfers: 0,
      legs: [
        {
          mode: 'RAIL',
          startTime: '2027-03-01T08:00:00Z',
          endTime: '2027-03-01T10:30:00Z',
          cancelled: true,
          from: { name: 'Milano Centrale', lat: 45.4864, lon: 9.2048 },
          to: { name: 'Siena', lat: 43.3186, lon: 11.3306 },
        },
      ],
    },
  ],
};

describe('TransitousProvider', () => {
  const query = {
    from: { lat: 45.4864, lon: 9.2048 },
    to: { lat: 43.3186, lon: 11.3306 },
    toName: 'Siena centro',
    time: '2027-03-01T08:00:00+01:00',
    arriveBy: false,
    maxItineraries: 5,
  };

  it('è disattivato finché non viene abilitato, e richiede un contatto', async () => {
    const f = fakeFetch(failIfCalled);
    await assert.rejects(new TransitousProvider(client(f.fn), config({ enableTransitous: false })).plan(query), { code: 'PROVIDER_DISABLED' });
    await assert.rejects(new TransitousProvider(client(f.fn), config({ contact: undefined })).plan(query), { code: 'PROVIDER_NOT_CONFIGURED' });
    assert.equal(f.calls.length, 0);
  });

  it('chiama /api/v6/plan e converte gli itinerari in Journey con ora locale', async () => {
    const f = fakeFetch(() => jsonResponse(PLAN_RESPONSE));
    const result = await new TransitousProvider(client(f.fn), config()).plan(query);

    const { url, init } = f.calls[0]!;
    assert.equal(url.pathname, '/api/v6/plan');
    assert.equal(url.searchParams.get('fromPlace'), '45.486400,9.204800');
    assert.match((init.headers as Record<string, string>)['User-Agent'] ?? '', /dev@example\.test/);

    assert.equal(result.cancelledItinerariesSkipped, 1);
    assert.equal(result.journeys.length, 1);
    const [train, walk, bus] = result.journeys[0]!.legs;
    assertPartial(train, { mode: 'train', depart: '2027-03-01T08:00:00+01:00', carrier: 'Trenitalia FR 9519', provider: 'transitous' });
    assert.equal(walk!.mode, 'walk');
    assertPartial(bus, { mode: 'bus', to: { name: 'Siena centro' } });
    assert.equal(train!.price, undefined);
    assert.match(result.attribution, /transitous\.org\/sources/);
  });

  it('usa la cache per la stessa ricerca e rispetta il limite giornaliero', async () => {
    const f = fakeFetch(() => jsonResponse(PLAN_RESPONSE));
    const provider = new TransitousProvider(client(f.fn), config(), () => new Date('2027-03-01T08:00:00Z'), 1);
    await provider.plan(query);
    await provider.plan(query);
    assert.equal(f.calls.length, 1, 'la seconda ricerca identica deve usare la cache');
    await assert.rejects(provider.plan({ ...query, maxItineraries: 3 }), { code: 'RATE_LIMITED', retryable: true });
  });

  it('accorcia i nomi troppo lunghi restituiti dal fornitore', async () => {
    const longName = 'Stazione '.repeat(40);
    const response = structuredClone(PLAN_RESPONSE);
    response.itineraries[0]!.legs[0]!.to.name = longName;
    const f = fakeFetch(() => jsonResponse(response));
    const result = await new TransitousProvider(client(f.fn), config()).plan(query);
    const name = result.journeys[0]!.legs[0]!.to.name;
    assert.equal(name.length, 200);
    assert.ok(name.endsWith('…'));
  });
});
