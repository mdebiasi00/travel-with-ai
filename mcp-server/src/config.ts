export const SERVER_NAME = 'travel-with-ai';
export const SERVER_VERSION = '0.2.0';

export interface TravelConfig {
  /** Email o URL di contatto inviato nello User-Agent (richiesto da Transitous). */
  contact: string | undefined;
  /**
   * Transitous è consentito perché il progetto è personale e open source (ADR 0003).
   * Si attiva quando c'è un contatto; TRAVEL_ENABLE_TRANSITOUS=0 lo spegne.
   */
  enableTransitous: boolean;
  timeoutMs: number;
}

const truthy = (value: string): boolean => ['1', 'true', 'yes', 'si', 'sì'].includes(value.toLowerCase());

/** Valore pulito: vuoto o segnaposto non sostituito (es. "${user_config.contact}") valgono come assenti. */
const clean = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed && !/^\$\{[^}]*\}$/.test(trimmed) ? trimmed : undefined;
};

/**
 * Legge la configurazione dalle variabili d'ambiente TRAVEL_*.
 * Il contatto arriva dalla configurazione del plugin (userConfig) oppure dalla variabile della shell.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): TravelConfig {
  const contact = clean(env.TRAVEL_CONTACT) ?? clean(env.TRAVEL_CONTACT_FROM_SHELL);
  const transitousFlag = clean(env.TRAVEL_ENABLE_TRANSITOUS) ?? '';
  const timeout = Number(env.TRAVEL_HTTP_TIMEOUT_MS);
  return {
    contact,
    enableTransitous: transitousFlag === '' ? contact !== undefined : truthy(transitousFlag),
    timeoutMs: Number.isFinite(timeout) && timeout >= 1000 && timeout <= 60_000 ? timeout : 15_000,
  };
}

/** User-Agent per le API esterne: nome, versione e, se configurato, il contatto. */
export function userAgent(config: TravelConfig): string {
  return `${SERVER_NAME}/${SERVER_VERSION}${config.contact ? ` (+${config.contact})` : ''}`;
}
