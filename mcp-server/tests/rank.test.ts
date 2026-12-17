import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ToolError } from '../src/lib/errors.js';
import { evaluateJourney } from '../src/scoring/evaluate.js';
import { paretoOptimal, PROFILES, rankForProfile } from '../src/scoring/rank.js';
import { assertPartial, eur, journey, leg, party } from './fixtures.js';

const p = party();

// Economica e lenta: bus notturno
const cheap = journey('bus', [
  leg({ mode: 'bus', from: 'Milano', to: 'Roma', depart: '2027-03-01T22:00:00+01:00', arrive: '2027-03-02T07:00:00+01:00', price: eur(40) }),
]);
// Veloce e cara: alta velocità in prima
const fast = journey('treno', [
  leg({ mode: 'train', from: 'Milano', to: 'Roma', depart: '2027-03-01T09:00:00+01:00', arrive: '2027-03-01T12:10:00+01:00', price: eur(220), comfortClass: 'premium' }),
]);
// Via di mezzo: volo più treno dall'aeroporto
const mid = journey('volo', [
  leg({ mode: 'flight', from: 'Milano Linate', to: 'Roma Fiumicino', depart: '2027-03-01T08:00:00+01:00', arrive: '2027-03-01T09:10:00+01:00', price: eur(110) }),
  leg({ mode: 'train', from: 'Roma Fiumicino', to: 'Roma Termini', depart: '2027-03-01T10:00:00+01:00', arrive: '2027-03-01T10:32:00+01:00', price: eur(28) }),
]);

const evaluations = [cheap, fast, mid].map((j) => evaluateJourney(j, p, 'EUR', undefined));
const rank = (name: keyof typeof PROFILES): string[] =>
  rankForProfile(evaluations, name, PROFILES[name].label, PROFILES[name].weights).ranking.map((r) => r.journeyId);

describe('classifiche per profilo', () => {
  it('cheapest mette prima il bus', () => {
    assert.equal(rank('cheapest')[0], 'bus');
  });

  it('fastest mette il bus notturno in fondo', () => {
    assert.notEqual(rank('fastest')[0], 'bus');
    assert.equal(rank('fastest').at(-1), 'bus');
  });

  it('premium ignora il prezzo e preferisce il treno in prima', () => {
    assert.equal(rank('premium')[0], 'treno');
  });

  it('le opzioni senza prezzo sono escluse dai profili che pesano il prezzo, non da premium', () => {
    const noPrice = journey('senza-prezzo', [
      leg({ mode: 'train', from: 'Milano', to: 'Roma', depart: '2027-03-01T10:00:00+01:00', arrive: '2027-03-01T13:00:00+01:00' }),
    ]);
    const all = [...evaluations, evaluateJourney(noPrice, p, 'EUR', undefined)];
    const cheapest = rankForProfile(all, 'cheapest', '', PROFILES.cheapest.weights);
    assert.equal(cheapest.excluded.length, 1);
    assertPartial(cheapest.excluded[0], { journeyId: 'senza-prezzo' });
    const premium = rankForProfile(all, 'premium', '', PROFILES.premium.weights);
    assert.ok(premium.ranking.some((r) => r.journeyId === 'senza-prezzo'));
  });

  it('le opzioni non fattibili non entrano in classifica', () => {
    const broken = journey('rotta', [
      leg({ mode: 'train', from: 'Milano', to: 'Bologna', depart: '2027-03-01T08:00:00+01:00', arrive: '2027-03-01T09:00:00+01:00', price: eur(10) }),
      leg({ mode: 'train', from: 'Bologna', to: 'Roma', depart: '2027-03-01T08:30:00+01:00', arrive: '2027-03-01T10:30:00+01:00', price: eur(10) }),
    ]);
    const all = [...evaluations, evaluateJourney(broken, p, 'EUR', undefined)];
    const r = rankForProfile(all, 'cheapest', '', PROFILES.cheapest.weights);
    assert.ok(!r.ranking.some((x) => x.journeyId === 'rotta'));
    assertPartial(r.excluded[0], { journeyId: 'rotta', reason: 'non fattibile' });
  });

  it('Pareto: il bus (il più economico) non è dominato', () => {
    const front = paretoOptimal(evaluations);
    assert.ok(front.includes('bus'));
    assert.ok(front.length >= 2);
  });
});

describe('prezzi e valute', () => {
  it('somma prezzi ed extra e calcola il prezzo per persona', () => {
    const e = evaluateJourney({ ...mid, extraCosts: [{ description: 'bagaglio', amount: eur(30) }] }, p, 'EUR', undefined);
    assertPartial(e.price, { total: 168, perTraveller: 84, complete: true });
  });

  it('senza fxRates un prezzo in altra valuta dà CURRENCY_MISMATCH; con fxRates converte', () => {
    const gbp = journey('gbp', [
      leg({ mode: 'train', from: 'Londra', to: 'Parigi', depart: '2027-03-01T09:00:00+00:00', arrive: '2027-03-01T12:20:00+01:00', price: { amount: 100, currency: 'GBP' } }),
    ]);
    assert.throws(() => evaluateJourney(gbp, p, 'EUR', undefined), (err: unknown) => err instanceof ToolError && err.code === 'CURRENCY_MISMATCH');
    const e = evaluateJourney(gbp, p, 'EUR', { base: 'EUR', rates: { GBP: 0.8 } });
    assert.equal(e.price.total, 125);
  });
});
