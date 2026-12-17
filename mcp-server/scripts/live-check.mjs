#!/usr/bin/env node
/**
 * Prova con dati veri: interroga i server reali e valuta i voli trovati con evaluate_journeys.
 *
 *   npm run live-check                         Milano Malpensa → Napoli, tra 60 giorni, 2 adulti
 *   npm run live-check -- --from FCO --to CTA --date 2027-03-20
 *
 * Usa il server impacchettato (dist/travel-mcp.mjs) e i server MCP remoti del plugin.
 * Invia solo tratte e date di esempio, nessun dato personale. Gli orari di Transitous
 * si provano solo se è impostata la variabile TRAVEL_CONTACT.
 */
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const isoIn = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const from = arg('from', 'MXP').toUpperCase();
const to = arg('to', 'NAP').toUpperCase();
const date = arg('date', isoIn(60));
const tz = arg('tz', 'Europe/Rome'); // fuso degli aeroporti della tratta di esempio
const UA = 'travel-with-ai/0.2.0 (live-check)';
const results = [];

const text = (res) => (res.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
async function step(name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - t0, detail });
  } catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t0, detail: String(e?.message ?? e).split('\n')[0].slice(0, 140) });
  }
}
async function remote(url) {
  const client = new Client({ name: 'travel-with-ai-live-check', version: '0.2.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { 'User-Agent': UA } } }));
  return client;
}

const local = new Client({ name: 'travel-with-ai-live-check', version: '0.2.0' });
await local.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../dist/travel-mcp.mjs', import.meta.url))],
    env: { ...process.env, TRAVEL_CONTACT: process.env.TRAVEL_CONTACT ?? '' },
    stderr: 'ignore',
  }),
);
const callLocal = async (name, args) => {
  const res = await local.callTool({ name, arguments: args });
  if (res.isError) throw new Error(text(res));
  return res.structuredContent;
};

let center;
await step('Photon: geocodifica di Napoli', async () => {
  const r = await callLocal('geocode_place', { query: 'Napoli', limit: 1 });
  center = r.candidates[0].coord;
  return `${r.candidates[0].name} (${r.candidates[0].kind}) ${center.lat.toFixed(4)}, ${center.lon.toFixed(4)}`;
});
await step('Frankfurter: EUR → USD, GBP', async () => {
  const r = await callLocal('get_exchange_rates', { base: 'EUR', quotes: ['USD', 'GBP'] });
  return `1 EUR = ${r.rates.USD} USD, ${r.rates.GBP} GBP (${r.date})`;
});

const journeys = [];
await step(`Kiwi: ${from} → ${to} il ${date}, 2 adulti`, async () => {
  const kiwi = await remote('https://mcp.kiwi.com');
  const [y, m, d] = date.split('-');
  const res = await kiwi.callTool({ name: 'search-flight', arguments: { flyFrom: from, flyTo: to, departureDate: `${d}/${m}/${y}`, adults: 2, currency: 'EUR', sort: 'price' } });
  await kiwi.close();
  const its = res.structuredContent?.itineraries ?? [];
  its.slice(0, 3).forEach((it, i) => {
    const segs = it.outbound.segments;
    journeys.push({
      id: `kiwi-${i + 1}`,
      label: segs.map((s) => `${s.carrierName ?? s.carrier} ${s.flightNumber ?? ''}`.trim()).join(' + '),
      legs: segs.map((s, k) => ({
        mode: 'flight',
        from: { name: s.fromName ?? s.from, code: s.from, tz },
        to: { name: s.toName ?? s.to, code: s.to, tz },
        depart: s.departureTime,
        arrive: s.arrivalTime,
        carrier: s.carrierName ?? s.carrier,
        provider: 'kiwi',
        ...(k === 0 ? { price: { amount: it.price, currency: 'EUR' }, priceUrl: it.bookingUrl, priceObservedAt: new Date().toISOString() } : {}),
      })),
    });
  });
  return `${its.length} itinerari; il più economico ${its[0]?.price ?? '?'} EUR (${its[0]?.outbound?.stops ?? '?'} scali)`;
});
await step(`Skiplagged: ${from} → ${to} il ${date}, 2 adulti`, async () => {
  const sk = await remote('https://mcp.skiplagged.com/mcp');
  const res = await sk.callTool({ name: 'sk_flights_search', arguments: { origin: from, destination: to, departureDate: date, adults: 2, currency: 'EUR', limit: 3, sort: 'price' } });
  await sk.close();
  const f = res.structuredContent?.flights ?? [];
  return `${f.length} voli; il più economico ${f[0]?.price?.amount ?? '?'} ${f[0]?.price?.currency ?? ''} (${f[0]?.type ?? '?'}), prezzi approssimati: ${res.structuredContent?.pricing?.approximate}`;
});
await step('Ferryhopper: Pireo → Mykonos, 15 giugno', async () => {
  const fh = await remote('https://mcp.ferryhopper.com/mcp');
  const year = new Date().getMonth() > 4 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  const res = await fh.callTool({ name: 'search_ferry_trips', arguments: { legs: [{ departureLocation: 'Piraeus', arrivalLocation: 'Mykonos', departureDate: `${year}-06-15` }] } });
  await fh.close();
  return text(res).split('\n')[0];
});
await step('trivago: hotel entro il centro di Napoli, 2 notti', async () => {
  if (!center) throw new Error('coordinate non disponibili');
  const tv = await remote('https://mcp.trivago.com/mcp');
  const res = await tv.callTool({
    name: 'trivago-accommodation-radius-search',
    arguments: { latitude: center.lat, longitude: center.lon, arrival: date, departure: isoIn(62), adults: 2, rooms: 1, country: 'IT', currency: 'EUR', language: 'IT_IT' },
  });
  await tv.close();
  const list = res.structuredContent?.accommodations ?? [];
  return `${list.length} alloggi (contiene system_message del fornitore: ${'system_message' in (res.structuredContent ?? {})})`;
});
if (process.env.TRAVEL_CONTACT) {
  await step('Transitous: treni Napoli Centrale → Salerno', async () => {
    const r = await callLocal('search_public_transport', { from: { lat: 40.8529, lon: 14.2727 }, to: { lat: 40.6754, lon: 14.7726 }, maxItineraries: 2 });
    return `${r.journeys.length} itinerari; attribuzione: ${r.attribution.slice(0, 40)}…`;
  });
}
if (journeys.length > 0) {
  await step('evaluate_journeys sui voli reali di Kiwi', async () => {
    const r = await callLocal('evaluate_journeys', { party: { adults: 2 }, currency: 'EUR', journeys, profiles: ['cheapest', 'fastest', 'low_stress'] });
    const best = (p) => r.rankings.find((x) => x.profile === p)?.ranking[0]?.journeyId;
    const e = r.journeys[0];
    return `più economica ${best('cheapest')}, più veloce ${best('fastest')}, meno stress ${best('low_stress')}; ${e.journeyId}: ${e.price.total} EUR, stress ${e.stress.score}/100 (${e.stress.label}), ${e.feasibility.label}`;
  });
}
await local.close();

console.log(`\nProva con dati veri (${new Date().toISOString()})\n`);
for (const r of results) console.log(`${r.ok ? 'OK  ' : 'ERR '} ${r.name} [${r.ms} ms]\n     ${r.detail}`);
if (!process.env.TRAVEL_CONTACT) console.log('\nNota: Transitous non provato (imposta TRAVEL_CONTACT per includerlo).');
process.exit(results.some((r) => !r.ok) ? 1 : 0);
