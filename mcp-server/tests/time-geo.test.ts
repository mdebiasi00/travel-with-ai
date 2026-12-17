import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { minutesBetween, overlapsNight, parseIso, toZonedIso } from '../src/lib/time.js';
import { haversineKm, isSameHub } from '../src/scoring/geo.js';
import { COORD, place } from './fixtures.js';

describe('tempo', () => {
  it('legge l\'ora locale e calcola i minuti anche tra fusi diversi', () => {
    assert.equal(parseIso('2027-03-01T23:15:00+01:00').localHour, 23);
    assert.equal(minutesBetween('2027-03-01T09:00:00+00:00', '2027-03-01T12:20:00+01:00'), 140);
  });

  it('rifiuta date senza fuso', () => {
    assert.throws(() => parseIso('2027-03-01T09:00:00'), /fuso esplicito/);
  });

  it('converte un istante UTC nell\'ora locale con l\'offset corretto, ora legale inclusa', () => {
    assert.equal(toZonedIso('2027-01-15T07:30:00Z', 'Europe/Rome'), '2027-01-15T08:30:00+01:00');
    assert.equal(toZonedIso('2027-07-15T07:30:00Z', 'Europe/Rome'), '2027-07-15T09:30:00+02:00');
    assert.equal(toZonedIso('2027-07-15T07:30:00Z', undefined), '2027-07-15T07:30:00Z');
    assert.equal(toZonedIso('2027-07-15T07:30:00Z', 'Fuso/Inesistente'), '2027-07-15T07:30:00Z');
  });

  it('riconosce gli intervalli che attraversano la notte', () => {
    assert.equal(overlapsNight('2027-03-01T22:00:00+01:00', '2027-03-02T07:00:00+01:00'), true);
    assert.equal(overlapsNight('2027-03-01T08:00:00+01:00', '2027-03-01T20:00:00+01:00'), false);
  });
});

describe('geografia', () => {
  it('distanza Roma Termini – Milano Centrale ≈ 477 km in linea d\'aria', () => {
    const km = haversineKm(COORD.ROMA_TERMINI, COORD.MILANO_CENTRALE);
    assert.ok(km > 470 && km < 485, `distanza ${km}`);
  });

  it('stesso nodo per codice, per vicinanza o per nome', () => {
    assert.equal(isSameHub(place('Fiumicino', 'FCO'), place('Roma FCO T3', 'fco')), true);
    assert.equal(isSameHub(place('A', undefined, COORD.FCO), place('B', undefined, { lat: 41.801, lon: 12.239 })), true);
    assert.equal(isSameHub(place('Napoli Centrale'), place('napoli centrale')), true);
    assert.equal(
      isSameHub(place('Napoli porto', undefined, COORD.NAPOLI_PORTO), place('Napoli Centrale', undefined, COORD.NAPOLI_CENTRALE)),
      false,
    );
  });
});
