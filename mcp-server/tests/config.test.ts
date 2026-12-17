import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig, userAgent } from '../src/config.js';

describe('configurazione', () => {
  it('Transitous si attiva da solo quando c\'è un contatto', () => {
    const c = loadConfig({ TRAVEL_CONTACT: ' https://example.test/progetto ' });
    assert.equal(c.contact, 'https://example.test/progetto');
    assert.equal(c.enableTransitous, true);
    assert.match(userAgent(c), /^travel-with-ai\/\S+ \(\+https:\/\/example\.test\/progetto\)$/);
  });

  it('senza contatto Transitous resta spento e lo User-Agent non contiene contatti', () => {
    const c = loadConfig({});
    assert.equal(c.contact, undefined);
    assert.equal(c.enableTransitous, false);
    assert.doesNotMatch(userAgent(c), /\(/);
  });

  it('TRAVEL_ENABLE_TRANSITOUS=0 lo spegne anche con il contatto', () => {
    assert.equal(loadConfig({ TRAVEL_CONTACT: 'dev@example.test', TRAVEL_ENABLE_TRANSITOUS: '0' }).enableTransitous, false);
  });

  it('timeout fuori intervallo torna al valore predefinito', () => {
    assert.equal(loadConfig({ TRAVEL_HTTP_TIMEOUT_MS: '50' }).timeoutMs, 15_000);
    assert.equal(loadConfig({ TRAVEL_HTTP_TIMEOUT_MS: '20000' }).timeoutMs, 20_000);
  });
});
