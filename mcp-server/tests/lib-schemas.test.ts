import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TtlCache } from '../src/lib/cache.js';
import { Leg } from '../src/schemas/common.js';
import { evaluateJourney } from '../src/scoring/evaluate.js';
import { journey, leg, party } from './fixtures.js';

describe('TtlCache', () => {
  it('scade dopo il TTL', () => {
    let now = 0;
    const cache = new TtlCache<string>(1000, 10, () => now);
    cache.set('a', 'uno');
    assert.equal(cache.get('a'), 'uno');
    now = 1000;
    assert.equal(cache.get('a'), undefined);
  });

  it('oltre la capienza elimina la voce più vecchia', () => {
    const cache = new TtlCache<number>(60_000, 2, () => 0);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    assert.equal(cache.get('a'), undefined);
    assert.equal(cache.get('b'), 2);
    assert.equal(cache.get('c'), 3);
  });
});

describe('schema Leg', () => {
  const base = {
    mode: 'train',
    from: { name: 'A' },
    to: { name: 'B' },
    depart: '2027-03-01T09:00:00+01:00',
    arrive: '2027-03-01T10:00:00+01:00',
    provider: 'test',
  };

  it('accetta solo link di prenotazione http(s)', () => {
    assert.equal(Leg.safeParse({ ...base, bookingUrl: 'https://www.kiwi.com/booking' }).success, true);
    assert.equal(Leg.safeParse({ ...base, bookingUrl: 'javascript:alert(1)' }).success, false);
    assert.equal(Leg.safeParse({ ...base, bookingUrl: 'data:text/html,x' }).success, false);
  });

  it('accetta orari con offset o locali (il fuso si controlla in evaluate_journeys), rifiuta testo libero', () => {
    assert.equal(Leg.safeParse({ ...base, depart: '2027-03-01T09:00:00' }).success, true);
    assert.equal(Leg.safeParse({ ...base, depart: 'domani alle 9' }).success, false);
    assert.equal(Leg.safeParse({ ...base, from: { name: 'A', tz: 'Europa/Roma' } }).success, false);
  });
});

describe('coerenza tra stress e fattibilità', () => {
  it('l\'arrivo notturno si giudica sull\'ultima tratta principale, non sul tratto a piedi finale', () => {
    const j = journey('A', [
      leg({ mode: 'train', from: 'Milano', to: 'Roma Termini', depart: '2027-03-01T19:00:00+01:00', arrive: '2027-03-01T22:30:00+01:00' }),
      leg({ mode: 'walk', from: 'Roma Termini', to: 'Hotel', depart: '2027-03-01T22:40:00+01:00', arrive: '2027-03-01T23:05:00+01:00' }),
    ]);
    const e = evaluateJourney(j, party(), 'EUR', undefined);
    assert.ok(!e.stress.factors.some((f) => f.code === 'late_arrival'));
    assert.ok(!e.feasibility.suggestions.some((s) => s.includes('Arrivo notturno')));
  });
});
