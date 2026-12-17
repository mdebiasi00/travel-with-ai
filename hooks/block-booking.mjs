#!/usr/bin/env node
/**
 * Hook PreToolUse di travel-with-ai: blocca i tool di prenotazione e pagamento dei server MCP
 * del plugin (es. create_booking di Ferryhopper). Il plugin cerca e confronta, non prenota:
 * la regola è deterministica, non affidata al modello (CLAUDE.md §4 e §10).
 *
 * Input su stdin: JSON con `tool_name` (es. "mcp__plugin_travel-with-ai_ferryhopper__create_booking").
 * Output su stdout: decisione "deny" in hookSpecificOutput se il tool è di prenotazione o pagamento.
 */
import { readFileSync } from 'node:fs';

const BLOCKED_TOOL = /^(create_booking|book_.*|.*_booking_intent|cancel_.*|.*payment.*|.*checkout.*|.*purchase.*)$/i;

let input;
try {
  input = JSON.parse(readFileSync(0, 'utf8') || '{}');
} catch {
  process.stderr.write('[travel-with-ai] hook block-booking: input non leggibile, nessuna decisione.\n');
  process.exit(0);
}

const toolName = String(input.tool_name ?? '');
const tool = toolName.split('__').pop() ?? '';

if (BLOCKED_TOOL.test(tool)) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `travel-with-ai non prenota e non paga: il tool "${toolName}" è bloccato. Dai all'utente il link del fornitore per prenotare.`,
      },
    }),
  );
}
