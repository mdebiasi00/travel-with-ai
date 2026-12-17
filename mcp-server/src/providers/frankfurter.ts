import { z } from 'zod';
import { TtlCache } from '../lib/cache.js';
import { ToolError } from '../lib/errors.js';
import type { HttpClient } from '../lib/http.js';

/**
 * Adapter per Frankfurter (https://frankfurter.dev): tassi di riferimento di banche centrali.
 * Gratuito, senza chiave, uso commerciale consentito, nessuna quota fissa (rate limit anti-abuso).
 * Tassi di riferimento giornalieri, NON quotazioni di mercato in tempo reale.
 */
export const FRANKFURTER_HOST = 'api.frankfurter.dev';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const RatesResponse = z.array(
  z.object({
    date: z.string(),
    base: z.string(),
    quote: z.string(),
    rate: z.number().positive(),
  }),
);

export interface ExchangeRates {
  provider: 'frankfurter';
  base: string;
  /** Data di riferimento dei tassi (YYYY-MM-DD). */
  date: string | null;
  rates: Record<string, number>;
  /** Valute richieste ma non restituite dal fornitore. */
  missing: string[];
  fetchedAt: string;
}

export class FrankfurterProvider {
  private readonly cache = new TtlCache<ExchangeRates>(CACHE_TTL_MS);

  constructor(
    private readonly http: HttpClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Tassi più recenti da `base` verso `quotes`; risultati in cache per 6 ore. */
  async latest(base: string, quotes: readonly string[]): Promise<ExchangeRates> {
    const wanted = [...new Set(quotes.filter((q) => q !== base))].sort();
    const includesBase = quotes.includes(base);
    const key = `${base}:${wanted.join(',')}:${includesBase}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const rates: Record<string, number> = includesBase ? { [base]: 1 } : {};
    const dates: string[] = [];

    if (wanted.length > 0) {
      const url = new URL(`https://${FRANKFURTER_HOST}/v2/rates`);
      url.searchParams.set('base', base);
      url.searchParams.set('quotes', wanted.join(','));
      const parsed = RatesResponse.safeParse(await this.http.getJson(url, 'Frankfurter'));
      if (!parsed.success) {
        throw new ToolError('UPSTREAM_BAD_RESPONSE', 'Frankfurter ha restituito un formato inatteso.');
      }
      for (const row of parsed.data) {
        if (row.base.toUpperCase() !== base) continue;
        const quote = row.quote.toUpperCase();
        if (wanted.includes(quote)) {
          rates[quote] = row.rate;
          dates.push(row.date);
        }
      }
    }

    const result: ExchangeRates = {
      provider: 'frankfurter',
      base,
      date: dates.length > 0 ? dates.sort().at(-1)! : null,
      rates,
      missing: wanted.filter((q) => rates[q] === undefined),
      fetchedAt: this.now().toISOString(),
    };
    this.cache.set(key, result);
    return result;
  }
}
