import { ToolError } from './errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Limite locale di richieste in 24 ore verso un servizio gratuito, per rispettarne
 * la politica d'uso (Photon). Superato il limite → RATE_LIMITED ritentabile.
 */
export class DailyBudget {
  private windowStart = 0;
  private used = 0;

  constructor(
    private readonly providerName: string,
    private readonly limit: number,
    private readonly now: () => Date,
  ) {}

  consume(): void {
    const nowMs = this.now().getTime();
    if (nowMs - this.windowStart > DAY_MS) {
      this.windowStart = nowMs;
      this.used = 0;
    }
    if (this.used >= this.limit) {
      throw new ToolError(
        'RATE_LIMITED',
        `Raggiunto il limite locale di ${this.limit} richieste a ${this.providerName} in 24 ore (politica d'uso del servizio).`,
        true,
      );
    }
    this.used++;
  }
}
