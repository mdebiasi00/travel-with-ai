/**
 * Log solo su stderr (stdout è riservato al protocollo MCP su stdio).
 * Regola: non loggare mai input dei tool (contengono dati sui viaggiatori).
 */
export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export const stderrLogger: Logger = {
  info: (m) => process.stderr.write(`[travel] ${m}\n`),
  warn: (m) => process.stderr.write(`[travel][warn] ${m}\n`),
  error: (m) => process.stderr.write(`[travel][error] ${m}\n`),
};

export const silentLogger: Logger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};
