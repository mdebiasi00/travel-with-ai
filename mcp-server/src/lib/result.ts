import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { toErrorPayload } from './errors.js';
import type { Logger } from './logger.js';

/** Risultato di successo: JSON leggibile in `content` e lo stesso oggetto in `structuredContent`. */
export function okResult(data: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
  };
}

/** Risultato di errore `{ error: { code, message, retryable } }`; logga solo gli errori interni, mai l'input. */
export function errorResult(err: unknown, logger: Logger, toolName: string): CallToolResult {
  const payload = toErrorPayload(err);
  if (payload.error.code === 'INTERNAL') {
    // Solo il messaggio, mai l'input: può contenere dati dei viaggiatori.
    const detail = err instanceof Error ? err.message : String(err);
    logger.error(`${toolName}: ${detail}`);
  }
  return {
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    structuredContent: { ...payload },
    isError: true,
  };
}

/** Esegue il corpo di un tool e converte eccezioni in errori strutturati. */
export async function runTool(
  toolName: string,
  logger: Logger,
  body: () => Promise<Record<string, unknown>> | Record<string, unknown>,
): Promise<CallToolResult> {
  try {
    return okResult(await body());
  } catch (err) {
    return errorResult(err, logger, toolName);
  }
}
