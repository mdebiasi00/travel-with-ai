import { ToolError } from './errors.js';

export type FetchFn = (input: URL, init: RequestInit) => Promise<Response>;

export interface HttpClientOptions {
  /** Host consentiti (allowlist). Le richieste verso altri host vengono rifiutate. */
  allowedHosts: readonly string[];
  userAgent: string;
  timeoutMs?: number;
  fetchFn?: FetchFn;
}

/**
 * Client HTTP minimale per gli adapter dei fornitori.
 * - solo HTTPS e solo host in allowlist (mai URL arrivati dall'input);
 * - redirect rifiutati, per non uscire dall'allowlist;
 * - errori mappati in ToolError con flag retryable.
 */
export class HttpClient {
  private readonly allowedHosts: ReadonlySet<string>;
  private readonly userAgent: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: FetchFn;

  constructor(options: HttpClientOptions) {
    this.allowedHosts = new Set(options.allowedHosts);
    this.userAgent = options.userAgent;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  }

  /** GET JSON verso un host in allowlist; ogni errore diventa un ToolError con flag retryable. */
  async getJson(url: URL, providerName: string): Promise<unknown> {
    if (url.protocol !== 'https:' || !this.allowedHosts.has(url.hostname)) {
      throw new ToolError('HOST_NOT_ALLOWED', `Host non consentito: ${url.hostname}`);
    }

    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method: 'GET',
        headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw new ToolError(
          'UPSTREAM_TIMEOUT',
          `${providerName} non ha risposto entro ${Math.round(this.timeoutMs / 1000)} secondi.`,
          true,
        );
      }
      throw new ToolError('UPSTREAM_UNAVAILABLE', `${providerName} non è raggiungibile.`, true);
    }

    if (response.status === 429) {
      throw new ToolError('RATE_LIMITED', `${providerName} ha limitato le richieste (HTTP 429). Riprova più tardi.`, true);
    }
    if (!response.ok) {
      throw new ToolError(
        'UPSTREAM_ERROR',
        `${providerName} ha risposto con HTTP ${response.status}.`,
        response.status >= 500,
      );
    }

    try {
      return await response.json();
    } catch {
      throw new ToolError('UPSTREAM_BAD_RESPONSE', `${providerName} ha restituito una risposta non JSON.`);
    }
  }
}
