import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { loadConfig, SERVER_VERSION } from '../src/config.js';
import { ToolError } from '../src/lib/errors.js';
import { HttpClient } from '../src/lib/http.js';
import { localToZonedIso } from '../src/lib/time.js';
import { PhotonProvider } from '../src/providers/photon.js';
import { evaluateJourney } from '../src/scoring/evaluate.js';
import { assertPartial, eur, fakeFetch, journey, jsonResponse, leg, party, place } from './fixtures.js';

const mcpRoot = fileURLToPath(new URL('../../', import.meta.url));
const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const readJson = (path: string): { version?: string; plugins?: { version: string }[] } =>
  JSON.parse(readFileSync(path, 'utf8'));

describe('orari locali senza fuso (formato Kiwi)', () => {
  it('aggiunge l\'offset corretto, ora legale compresa', () => {
    assert.equal(localToZonedIso('2027-02-12T13:00:00', 'Europe/Rome'), '2027-02-12T13:00:00+01:00');
    assert.equal(localToZonedIso('2027-07-12T13:00:00', 'Europe/Rome'), '2027-07-12T13:00:00+02:00');
    assert.equal(localToZonedIso('2027-07-12T08:15:00', 'America/New_York'), '2027-07-12T08:15:00-04:00');
  });

  it('evaluate_journeys accetta orari locali se il luogo ha tz', () => {
    const j = journey('kiwi', [
      leg({
        mode: 'flight',
        from: { ...place('Milano Malpensa', 'MXP'), tz: 'Europe/Rome' },
        to: { ...place('Napoli', 'NAP'), tz: 'Europe/Rome' },
        depart: '2027-02-12T13:00:00',
        arrive: '2027-02-12T14:30:00',
        provider: 'kiwi',
        price: eur(52),
      }),
    ]);
    const e = evaluateJourney(j, party(), 'EUR', undefined);
    assertPartial(e.summary, { depart: '2027-02-12T13:00:00+01:00', arrive: '2027-02-12T14:30:00+01:00', durationMinutes: 90 });
  });

  it('senza offset e senza tz dà un errore chiaro', () => {
    const j = journey('x', [leg({ mode: 'flight', from: 'Milano', to: 'Napoli', depart: '2027-02-12T13:00:00', arrive: '2027-02-12T14:30:00' })]);
    assert.throws(() => evaluateJourney(j, party(), 'EUR', undefined), (e: unknown) => e instanceof ToolError && /fuso IANA/.test(e.message));
  });
});

describe('configurazione dal plugin', () => {
  it('ignora i segnaposto non sostituiti e usa la variabile della shell come riserva', () => {
    assert.equal(loadConfig({ TRAVEL_CONTACT: '${user_config.contact}' }).contact, undefined);
    assert.equal(loadConfig({ TRAVEL_CONTACT: '', TRAVEL_CONTACT_FROM_SHELL: 'dev@example.test' }).contact, 'dev@example.test');
    assert.equal(loadConfig({ TRAVEL_CONTACT: 'a@example.test', TRAVEL_CONTACT_FROM_SHELL: 'b@example.test' }).contact, 'a@example.test');
    assert.equal(loadConfig({ TRAVEL_ENABLE_TRANSITOUS: '${TRAVEL_ENABLE_TRANSITOUS}', TRAVEL_CONTACT: 'a@example.test' }).enableTransitous, true);
  });

  it('la versione è la stessa in plugin, marketplace, package e server', () => {
    assert.equal(readJson(`${repoRoot}.claude-plugin/plugin.json`).version, SERVER_VERSION);
    assert.equal(readJson(`${repoRoot}.claude-plugin/marketplace.json`).plugins?.[0]?.version, SERVER_VERSION);
    assert.equal(readJson(`${mcpRoot}package.json`).version, SERVER_VERSION);
  });
});

describe('PhotonProvider', () => {
  const http = (fn: Parameters<typeof fakeFetch>[0]) => {
    const f = fakeFetch(fn);
    return { f, client: new HttpClient({ allowedHosts: ['photon.komoot.io'], userAgent: 'test', fetchFn: f.fn }) };
  };

  it('converte il GeoJSON in candidati con coordinate e usa la cache', async () => {
    const { f, client } = http(() =>
      jsonResponse({
        features: [
          {
            geometry: { coordinates: [12.9653746, 40.8950207] },
            properties: { name: 'Porto di Ponza', osm_key: 'leisure', osm_value: 'marina', city: 'Ponza', country: 'Italia', countrycode: 'IT' },
          },
        ],
      }),
    );
    const photon = new PhotonProvider(client);
    const r = await photon.search({ query: 'Porto di Ponza', limit: 1, lang: 'default' });
    assertPartial(r.candidates[0], { name: 'Porto di Ponza', kind: 'leisure:marina', countryCode: 'IT', coord: { lat: 40.8950207, lon: 12.9653746 } });
    assert.match(r.attribution, /OpenStreetMap/);
    await photon.search({ query: 'Porto di Ponza', limit: 1, lang: 'default' });
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0]!.url.searchParams.get('lang'), null, 'la lingua "default" non va inviata');
  });

  it('segnala un formato inatteso', async () => {
    const { client } = http(() => jsonResponse({ results: [] }));
    await assert.rejects(new PhotonProvider(client).search({ query: 'x y', limit: 1, lang: 'en' }), { code: 'UPSTREAM_BAD_RESPONSE' });
  });
});

describe('server impacchettato (dist/travel-mcp.mjs)', () => {
  it('è aggiornato rispetto ai sorgenti', () => {
    const r = spawnSync(process.execPath, ['scripts/bundle.mjs', '--check'], { cwd: mcpRoot, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });

  it('parte da solo via stdio ed espone tutti i tool', async () => {
    const client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [`${mcpRoot}dist/travel-mcp.mjs`], stderr: 'ignore' }));
    try {
      const { tools } = await client.listTools();
      assert.equal(tools.length, 8);
      assert.ok(tools.some((t) => t.name === 'geocode_place'));
    } finally {
      await client.close();
    }
  });
});
