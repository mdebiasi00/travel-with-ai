/**
 * Errori interpretabili dal modello: { error: { code, message, retryable } }.
 * Mai stack trace o dettagli interni nell'output dei tool.
 */
export type ErrorCode =
  | 'INVALID_INPUT'
  | 'CURRENCY_MISMATCH'
  | 'PROVIDER_NOT_CONFIGURED'
  | 'PROVIDER_DISABLED'
  | 'HOST_NOT_ALLOWED'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_UNAVAILABLE'
  | 'UPSTREAM_ERROR'
  | 'UPSTREAM_BAD_RESPONSE'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export class ToolError extends Error {
  readonly code: ErrorCode;
  readonly retryable: boolean;

  constructor(code: ErrorCode, message: string, retryable = false) {
    super(message);
    this.name = 'ToolError';
    this.code = code;
    this.retryable = retryable;
  }
}

export interface ToolErrorPayload {
  error: { code: ErrorCode; message: string; retryable: boolean };
}

/** Converte qualsiasi eccezione nel formato di errore dei tool; gli errori imprevisti diventano INTERNAL senza dettagli. */
export function toErrorPayload(err: unknown): ToolErrorPayload {
  if (err instanceof ToolError) {
    return { error: { code: err.code, message: err.message, retryable: err.retryable } };
  }
  return {
    error: {
      code: 'INTERNAL',
      message: 'Errore interno del server travel. Il dato non è disponibile: non stimarlo, riferiscilo all\'utente.',
      retryable: false,
    },
  };
}
