import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyzeConnections } from '../src/scoring/connections.js';
import { evaluateJourney } from '../src/scoring/evaluate.js';
import { assertIncludesAll, assertPartial, COORD, eur, journey, leg, party, place } from './fixtures.js';

const FCO = place('Roma Fiumicino', 'FCO', COORD.FCO);
const AMS = place('Amsterdam Schiphol', 'AMS');
const OSL = place('Oslo Gardermoen', 'OSL');
const codes = (e: ReturnType<typeof evaluateJourney>): string[] => e.stress.factors.map((f) => f.code);

describe('analisi delle coincidenze', () => {
  it('volo → volo sullo stesso biglietto con 70 minuti: tirata ma protetta, fattibile', () => {
    const j = journey('A', [
      leg({ mode: 'flight', from: FCO, to: AMS, depart: '2027-03-01T07:00:00+01:00', arrive: '2027-03-01T09:30:00+01:00', ticketGroup: 'pnr1', price: eur(200) }),
      leg({ mode: 'flight', from: AMS, to: OSL, depart: '2027-03-01T10:40:00+01:00', arrive: '2027-03-01T12:30:00+01:00', ticketGroup: 'pnr1' }),
    ]);
    const e = evaluateJourney(j, party(), 'EUR', undefined);
    assertPartial(e.connections[0], { waitMinutes: 70, requiredMinutes: 60, status: 'tight', protected: true });
    assert.equal(e.feasibility.verdict, 'feasible');
    assert.equal(e.stress.level, 'low');
  });

  it('self-transfer con bagagli e 90 minuti: critico e sconsigliato', () => {
    const j = journey('B', [
      leg({ mode: 'flight', from: FCO, to: AMS, depart: '2027-03-01T07:00:00+01:00', arrive: '2027-03-01T09:30:00+01:00', price: eur(80) }),
      leg({ mode: 'flight', from: AMS, to: OSL, depart: '2027-03-01T11:00:00+01:00', arrive: '2027-03-01T12:50:00+01:00', price: eur(60) }),
    ]);
    const e = evaluateJourney(j, party({ checkedBags: 1 }), 'EUR', undefined);
    assertPartial(e.connections[0], { requiredMinutes: 150, status: 'critical', protected: false });
    assert.equal(e.feasibility.verdict, 'not_recommended');
    assertIncludesAll(codes(e), ['connection_critical', 'self_transfer', 'self_transfer_bags']);
  });

  it('la tratta successiva parte prima dell\'arrivo: non fattibile', () => {
    const j = journey('C', [
      leg({ mode: 'train', from: 'Milano Centrale', to: 'Roma Termini', depart: '2027-03-01T08:00:00+01:00', arrive: '2027-03-01T11:10:00+01:00' }),
      leg({ mode: 'bus', from: 'Roma Termini', to: 'Pescara', depart: '2027-03-01T11:00:00+01:00', arrive: '2027-03-01T13:30:00+01:00' }),
    ]);
    const e = evaluateJourney(j, party(), 'EUR', undefined);
    assert.equal(e.connections[0]?.status, 'impossible');
    assert.equal(e.feasibility.verdict, 'not_feasible');
  });

  it('cambio di nodo: stima il trasferimento dalla distanza', () => {
    const j = journey('D', [
      leg({ mode: 'flight', from: 'Parigi', to: FCO, depart: '2027-03-01T09:00:00+01:00', arrive: '2027-03-01T11:00:00+01:00' }),
      leg({
        mode: 'train',
        from: place('Roma Termini', undefined, COORD.ROMA_TERMINI),
        to: 'Napoli Centrale',
        depart: '2027-03-01T14:00:00+01:00',
        arrive: '2027-03-01T15:10:00+01:00',
      }),
    ]);
    const [c] = analyzeConnections(j, party());
    assertPartial(c, { hubChange: true, transferEstimate: 'distance', status: 'ok' });
    assert.ok(c!.hubDistanceKm! > 20 && c!.hubDistanceKm! < 30, `distanza ${c!.hubDistanceKm}`);
  });

  it('le tratte a piedi vengono assorbite nella coincidenza', () => {
    const j = journey('E', [
      leg({ mode: 'ferry', from: 'Palermo', to: place('Napoli porto', undefined, COORD.NAPOLI_PORTO), depart: '2027-03-01T20:00:00+01:00', arrive: '2027-03-02T06:30:00+01:00', sleeper: true }),
      leg({ mode: 'walk', from: place('Napoli porto', undefined, COORD.NAPOLI_PORTO), to: place('Napoli Centrale', undefined, COORD.NAPOLI_CENTRALE), depart: '2027-03-02T06:45:00+01:00', arrive: '2027-03-02T07:15:00+01:00' }),
      leg({ mode: 'train', from: place('Napoli Centrale', undefined, COORD.NAPOLI_CENTRALE), to: 'Roma Termini', depart: '2027-03-02T08:00:00+01:00', arrive: '2027-03-02T09:10:00+01:00' }),
    ]);
    const connections = analyzeConnections(j, party());
    assert.equal(connections.length, 1);
    // 15' di sbarco + 30' a piedi + 10' per salire sul treno
    assertPartial(connections[0], { fromMode: 'ferry', toMode: 'train', transferEstimate: 'walk_legs', requiredMinutes: 55, waitMinutes: 90 });
  });

  it('attesa notturna tra due voli: segnalata e fattibile con riserva', () => {
    const j = journey('F', [
      leg({ mode: 'flight', from: FCO, to: AMS, depart: '2027-03-01T19:00:00+01:00', arrive: '2027-03-01T21:30:00+01:00' }),
      leg({ mode: 'flight', from: AMS, to: OSL, depart: '2027-03-02T07:00:00+01:00', arrive: '2027-03-02T08:50:00+01:00' }),
    ]);
    const e = evaluateJourney(j, party(), 'EUR', undefined);
    assertPartial(e.connections[0], { status: 'long', overnight: true });
    assert.equal(e.feasibility.verdict, 'feasible_with_caveats');
    assertIncludesAll(codes(e), ['overnight_layover']);
  });

  it('i bambini piccoli aumentano tempi richiesti e stress', () => {
    const legs = [
      leg({ mode: 'train', from: 'Milano Centrale', to: 'Bologna', depart: '2027-03-01T05:30:00+01:00', arrive: '2027-03-01T06:35:00+01:00' }),
      leg({ mode: 'train', from: 'Bologna', to: 'Firenze', depart: '2027-03-01T06:50:00+01:00', arrive: '2027-03-01T07:30:00+01:00' }),
    ];
    const adults = evaluateJourney(journey('G', legs), party(), 'EUR', undefined);
    const family = evaluateJourney(journey('G', legs), party({ childrenAges: [3] }), 'EUR', undefined);
    assert.ok(family.connections[0]!.requiredMinutes > adults.connections[0]!.requiredMinutes);
    assert.ok(family.stress.score > adults.stress.score);
    assertIncludesAll(codes(adults), ['early_departure']);
  });

  it('notte seduti senza cuccetta e tratte non verificate aumentano lo stress', () => {
    const j = journey('H', [
      leg({ mode: 'bus', from: 'Roma', to: 'Monaco di Baviera', depart: '2027-03-01T20:00:00+01:00', arrive: '2027-03-02T07:30:00+01:00', verified: false }),
    ]);
    const e = evaluateJourney(j, party(), 'EUR', undefined);
    assertIncludesAll(codes(e), ['night_seated', 'long_bus', 'unverified_leg']);
    assert.equal(e.feasibility.verdict, 'feasible_with_caveats');
  });

  it('rifiuta una tratta con arrivo precedente alla partenza', () => {
    const j = journey('I', [leg({ mode: 'train', from: 'A', to: 'B', depart: '2027-03-01T10:00:00+01:00', arrive: '2027-03-01T09:00:00+01:00' })]);
    assert.throws(() => evaluateJourney(j, party(), 'EUR', undefined), /arrivo precede la partenza/);
  });
});
