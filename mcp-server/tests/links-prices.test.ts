import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ToolError } from '../src/lib/errors.js';
import { evaluateJourney } from '../src/scoring/evaluate.js';
import { buildSearchLinks } from '../src/tools/search-links.js';
import { assertPartial, eur, journey, leg, party } from './fixtures.js';

type Links = { links: { site: string; url: string; prefilled: boolean; note?: string }[] };
const linksOf = (result: Record<string, unknown>): Links['links'] => (result as Links).links;
const bySite = (result: Record<string, unknown>, site: string) => linksOf(result).find((l) => l.site === site);

describe('build_search_links', () => {
  it('voli con codici IATA: Google Voli, Skyscanner, Kayak e momondo precompilati', () => {
    const r = buildSearchLinks({ kind: 'flight', from: 'mxp', to: 'FCO', date: '2027-06-14', returnDate: '2027-06-20', party: party() });
    assert.match(bySite(r, 'Google Voli')!.url, /^https:\/\/www\.google\.com\/travel\/flights\?q=Flights%20from%20mxp%20to%20FCO%20on%202027-06-14%20returning%202027-06-20/);
    assert.equal(bySite(r, 'Skyscanner')!.url, 'https://www.skyscanner.it/trasporti/voli/mxp/fco/270614/270620/?adultsv2=2');
    assert.equal(bySite(r, 'Kayak')!.url, 'https://www.kayak.it/flights/MXP-FCO/2027-06-14/2027-06-20/2adults');
    assert.equal(bySite(r, 'momondo')!.prefilled, true);
    assert.equal(bySite(r, 'Kiwi.com')!.prefilled, false);
  });

  it('voli senza codici IATA: solo Google Voli è precompilato', () => {
    const r = buildSearchLinks({ kind: 'flight', from: 'Milano', to: 'Roma', date: '2027-06-14', party: party() });
    assert.equal(bySite(r, 'Google Voli')!.prefilled, true);
    assert.equal(bySite(r, 'Skyscanner')!.prefilled, false);
    assert.match(bySite(r, 'Skyscanner')!.note ?? '', /IATA/);
  });

  it('alloggi: Booking.com con le età dei bambini, Airbnb con adulti dai 13 anni e neonati', () => {
    const r = buildSearchLinks({ kind: 'lodging', to: 'Roma', date: '2027-06-14', returnDate: '2027-06-16', party: party({ childrenAges: [1, 8, 15] }) });
    assert.match(bySite(r, 'Booking.com')!.url, /group_adults=2&group_children=3&age=1&age=8&age=15/);
    assert.match(bySite(r, 'Airbnb')!.url, /adults=3&children=1&infants=1$/);
  });

  it('rifiuta date incoerenti e dati mancanti', () => {
    const p = party();
    assert.throws(() => buildSearchLinks({ kind: 'lodging', to: 'Roma', date: '2027-06-14', party: p }), ToolError);
    assert.throws(() => buildSearchLinks({ kind: 'ground', to: 'Roma', date: '2027-06-14', party: p }), ToolError);
    assert.throws(() => buildSearchLinks({ kind: 'flight', from: 'MXP', to: 'FCO', date: '2027-06-14', returnDate: '2027-06-01', party: p }), /precede/);
  });
});

describe('prezzi con fonte e link di verifica', () => {
  it('i prezzi noti riportano la fonte, quelli mancanti il link dove verificarli', () => {
    const j = journey('A', [
      leg({ mode: 'flight', from: 'Milano', to: 'Napoli', depart: '2027-06-14T06:40:00+02:00', arrive: '2027-06-14T08:05:00+02:00', provider: 'kiwi', price: eur(178), priceUrl: 'https://www.kiwi.com/booking/abc', priceObservedAt: '2026-12-17T10:00:00+01:00' }),
      leg({ mode: 'ferry', from: 'Napoli', to: 'Ponza', depart: '2027-06-14T10:30:00+02:00', arrive: '2027-06-14T13:10:00+02:00', provider: 'utente', priceUrl: 'https://www.ferryhopper.com/it/' }),
    ]);
    const e = evaluateJourney(j, party(), 'EUR', undefined);
    assertPartial(e.price, { total: null, complete: false });
    assert.deepEqual(e.price.sources, [{ leg: 0, provider: 'kiwi', url: 'https://www.kiwi.com/booking/abc', observedAt: '2026-12-17T10:00:00+01:00' }]);
    assert.deepEqual(e.price.missingPrices, [{ leg: 1, route: 'Napoli → Ponza', checkUrl: 'https://www.ferryhopper.com/it/' }]);
  });
});

describe('biglietti hidden city', () => {
  const hidden = journey('H', [
    leg({ mode: 'flight', from: 'Milano', to: 'Monaco', depart: '2027-06-14T07:00:00+02:00', arrive: '2027-06-14T08:10:00+02:00', provider: 'skiplagged', price: eur(60), hiddenCity: true }),
  ]);

  it('aumentano lo stress e rendono il viaggio fattibile con riserva', () => {
    const e = evaluateJourney(hidden, party(), 'EUR', undefined);
    assert.ok(e.stress.factors.some((f) => f.code === 'hidden_city'));
    assert.equal(e.feasibility.verdict, 'feasible_with_caveats');
  });

  it('con bagaglio da stiva sono sconsigliati', () => {
    const e = evaluateJourney(hidden, party({ checkedBags: 1 }), 'EUR', undefined);
    assert.equal(e.feasibility.verdict, 'not_recommended');
  });
});

describe('hook block-booking', () => {
  const script = fileURLToPath(new URL('../../../hooks/block-booking.mjs', import.meta.url));
  const run = (stdin: string) => spawnSync(process.execPath, [script], { input: stdin, encoding: 'utf8' });

  it('blocca i tool di prenotazione dei server del plugin', () => {
    const r = run(JSON.stringify({ tool_name: 'mcp__plugin_travel-with-ai_ferryhopper__create_booking' }));
    assert.equal(r.status, 0);
    assertPartial(JSON.parse(r.stdout), { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny' } });
  });

  it('lascia passare ricerca e link di prenotazione', () => {
    for (const tool of ['get_booking_link', 'get_booking_requirements', 'search_ferry_trips', 'sk_flights_search', 'search-flight']) {
      const r = run(JSON.stringify({ tool_name: `mcp__plugin_travel-with-ai_x__${tool}` }));
      assert.equal(r.stdout, '', tool);
    }
  });

  it('con input non leggibile non decide e non fallisce', () => {
    const r = run('non è json');
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  });
});
