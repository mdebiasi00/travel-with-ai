import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { FetchFn } from '../src/lib/http.js';
import { silentLogger } from '../src/lib/logger.js';
import { createServer } from '../src/server.js';
import { assertPartial, failIfCalled, fakeFetch } from './fixtures.js';

let client: Client | undefined;

async function connect(fetchFn: FetchFn = fakeFetch(failIfCalled).fn): Promise<Client> {
  const server = createServer({
    config: { contact: undefined, enableTransitous: false, timeoutMs: 5000 },
    logger: silentLogger,
    fetchFn,
    now: () => new Date('2026-12-17T10:00:00Z'),
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(clientTransport);
  return client;
}

afterEach(async () => {
  await client?.close();
  client = undefined;
});

type CallResult = Awaited<ReturnType<Client['callTool']>>;
const errorOf = (result: CallResult): unknown => {
  const content = result.content as { type: string; text: string }[];
  return JSON.parse(content[0]!.text);
};

const trainLeg = (price: { amount: number; currency: string }) => ({
  mode: 'train',
  from: { name: 'Milano' },
  to: { name: 'Roma' },
  depart: '2027-03-01T09:00:00+01:00',
  arrive: '2027-03-01T12:10:00+01:00',
  provider: 'test',
  price,
});

describe('server MCP', () => {
  it('espone i tool attesi, tutti in sola lettura e descritti', async () => {
    const c = await connect();
    const { tools } = await c.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), [
      'build_search_links',
      'convert_currency',
      'evaluate_journeys',
      'geocode_place',
      'get_exchange_rates',
      'list_data_sources',
      'rank_by_proximity',
      'search_public_transport',
    ]);
    for (const tool of tools) {
      assert.equal(tool.annotations?.readOnlyHint, true, tool.name);
      assert.ok((tool.description?.length ?? 0) > 80, `${tool.name}: descrizione troppo corta`);
    }
  });

  it('evaluate_journeys restituisce valutazioni e classifiche', async () => {
    const c = await connect();
    const result = await c.callTool({
      name: 'evaluate_journeys',
      arguments: {
        party: { adults: 2 },
        currency: 'EUR',
        journeys: [{ id: 'A', legs: [trainLeg({ amount: 120, currency: 'EUR' })] }],
        profiles: ['cheapest', 'comfort'],
      },
    });
    assert.ok(!result.isError, JSON.stringify(result.content));
    const data = result.structuredContent as { rankings: { profile: string }[]; journeys: { price: { total: number } }[] };
    assert.deepEqual(data.rankings.map((r) => r.profile), ['cheapest', 'comfort']);
    assert.equal(data.journeys[0]!.price.total, 120);
  });

  it('un errore di dominio diventa { error: { code, message, retryable } }', async () => {
    const c = await connect();
    const result = await c.callTool({
      name: 'evaluate_journeys',
      arguments: {
        party: { adults: 1 },
        currency: 'EUR',
        journeys: [{ id: 'A', legs: [trainLeg({ amount: 90, currency: 'GBP' })] }],
      },
    });
    assert.equal(result.isError, true);
    assertPartial(errorOf(result), { error: { code: 'CURRENCY_MISMATCH', retryable: false } });
  });

  it('un input non valido viene rifiutato prima del calcolo', async () => {
    const c = await connect();
    const result = await c.callTool({
      name: 'evaluate_journeys',
      arguments: { party: { adults: 0 }, currency: 'euro', journeys: [] },
    });
    assert.equal(result.isError, true);
  });

  it('search_public_transport disattivato risponde con un errore chiaro, senza chiamate di rete', async () => {
    const f = fakeFetch(failIfCalled);
    const c = await connect(f.fn);
    const result = await c.callTool({
      name: 'search_public_transport',
      arguments: { from: { lat: 45.48, lon: 9.2 }, to: { lat: 43.31, lon: 11.33 } },
    });
    assert.equal(result.isError, true);
    assertPartial(errorOf(result), { error: { code: 'PROVIDER_DISABLED' } });
    assert.equal(f.calls.length, 0);
  });

  it('rank_by_proximity ordina per distanza e filtra per capacità', async () => {
    const c = await connect();
    const result = await c.callTool({
      name: 'rank_by_proximity',
      arguments: {
        targets: [{ name: 'Colosseo', coord: { lat: 41.8902, lon: 12.4922 } }],
        candidates: [
          { id: 'lontano', name: 'Hotel EUR', coord: { lat: 41.8329, lon: 12.4664 }, capacity: 4 },
          { id: 'vicino', name: 'B&B Monti', coord: { lat: 41.8958, lon: 12.4936 }, capacity: 4 },
          { id: 'piccolo', name: 'Monolocale', coord: { lat: 41.891, lon: 12.493 }, capacity: 2 },
        ],
        travellers: 3,
      },
    });
    const data = result.structuredContent as { ranked: { id: string }[]; excluded: { id: string }[] };
    assert.deepEqual(data.ranked.map((r) => r.id), ['vicino', 'lontano']);
    assert.deepEqual(data.excluded.map((e) => e.id), ['piccolo']);
  });

  it('get_exchange_rates e convert_currency usano Frankfurter con una sola chiamata grazie alla cache', async () => {
    const f = fakeFetch(() =>
      new Response(JSON.stringify([{ date: '2026-12-17', base: 'EUR', quote: 'USD', rate: 1.07 }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const c = await connect(f.fn);
    const rates = await c.callTool({ name: 'get_exchange_rates', arguments: { base: 'EUR', quotes: ['USD'] } });
    assertPartial(rates.structuredContent, { provider: 'frankfurter', base: 'EUR', rates: { USD: 1.07 } });
    const converted = await c.callTool({ name: 'convert_currency', arguments: { amount: 100, from: 'EUR', to: 'USD' } });
    assertPartial(converted.structuredContent, { rate: 1.07, converted: 107 });
    assert.equal(f.calls.length, 1);
  });

  it('list_data_sources filtra per categoria', async () => {
    const c = await connect();
    const result = await c.callTool({ name: 'list_data_sources', arguments: { category: 'ferries' } });
    const ids = (result.structuredContent as { sources: { id: string }[] }).sources.map((s) => s.id);
    assert.ok(ids.includes('ferryhopper'));
    assert.ok(!ids.includes('trivago'));
  });
});
