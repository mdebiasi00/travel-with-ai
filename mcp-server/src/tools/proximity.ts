import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { runTool } from '../lib/result.js';
import { Coordinates, Money } from '../schemas/common.js';
import { haversineKm, round } from '../scoring/geo.js';
import { READ_ONLY_LOCAL, type ToolDeps } from './types.js';

const DESCRIPTION = `Ordina alloggi (o altri luoghi candidati) per vicinanza a una o più mete e filtra per capacità.

Usalo dopo aver raccolto gli alloggi dai tool di ricerca (trivago, Booking.com, Expedia...), per rispondere a "quale alloggio è più comodo per raggiungere X e Y". Le distanze sono in linea d'aria (formula dell'emisenoverso): non sono tempi a piedi o in auto. Per i tempi reali usa search_public_transport o un servizio di mappe.
Con travellers esclude i candidati con capacità nota inferiore al numero di persone. I candidati con capacità ignota restano, segnalati.
Calcolo locale: nessuna chiamata esterna.
Output: { method, note, ranked[{ rank, id, name, distanceKm, distances[], capacity, capacityStatus, price, provider }], excluded[] }.`;

const Target = z.object({
  name: z.string().min(1).max(200).describe('Nome della meta, es. "Colosseo", "porto di Piombino"'),
  coord: Coordinates,
});

const Candidate = z.object({
  id: z.string().min(1).max(100).describe('Id dell\'alloggio presso il fornitore, o un id assegnato da te'),
  name: z.string().min(1).max(300).describe('Nome dell\'alloggio'),
  coord: Coordinates,
  price: Money.optional().describe('Prezzo del soggiorno, se noto: viene solo riportato, non convertito'),
  capacity: z.number().int().min(1).max(100).optional().describe('Posti letto disponibili, se il fornitore li indica'),
  provider: z.string().max(100).optional().describe('Fonte: "trivago", "booking", ...'),
});

const ProximityInput = z.object({
  targets: z.array(Target).min(1).max(20).describe('Mete da raggiungere dall\'alloggio'),
  candidates: z.array(Candidate).min(1).max(200).describe('Alloggi o luoghi da ordinare'),
  aggregate: z
    .enum(['average', 'nearest', 'farthest'])
    .default('average')
    .describe('Con più mete: media delle distanze, la meta più vicina o la più lontana'),
  maxKm: z.number().positive().max(1000).optional().describe('Esclude i candidati oltre questa distanza aggregata'),
  travellers: z.number().int().min(1).max(100).optional().describe('Persone da ospitare'),
});

type ProximityArgs = z.infer<typeof ProximityInput>;
type CandidateT = z.infer<typeof Candidate>;
type CapacityStatus = 'ok' | 'unknown' | 'not_requested' | 'insufficient';

function aggregateKm(kms: readonly number[], mode: ProximityArgs['aggregate']): number {
  if (mode === 'nearest') return Math.min(...kms);
  if (mode === 'farthest') return Math.max(...kms);
  return kms.reduce((a, b) => a + b, 0) / kms.length;
}

function capacityStatus(candidate: CandidateT, travellers: number | undefined): CapacityStatus {
  if (travellers === undefined) return 'not_requested';
  if (candidate.capacity === undefined) return 'unknown';
  return candidate.capacity >= travellers ? 'ok' : 'insufficient';
}

/** Ordina i candidati per distanza aggregata dalle mete, escludendo capienza insufficiente e distanze oltre il limite. */
export function rankByProximity(args: ProximityArgs): Record<string, unknown> {
  const evaluated = args.candidates.map((c) => {
    const distances = args.targets.map((t) => ({ target: t.name, km: haversineKm(c.coord, t.coord) }));
    return { c, distances, distanceKm: aggregateKm(distances.map((d) => d.km), args.aggregate), capacity: capacityStatus(c, args.travellers) };
  });

  const exclusion = (row: (typeof evaluated)[number]): string | undefined => {
    if (row.capacity === 'insufficient') return `capacità ${row.c.capacity} < ${args.travellers} persone`;
    if (args.maxKm !== undefined && row.distanceKm > args.maxKm) {
      return `a ${round(row.distanceKm, 1)} km, oltre il limite di ${args.maxKm} km`;
    }
    return undefined;
  };

  const kept = evaluated.filter((row) => exclusion(row) === undefined).sort((a, b) => a.distanceKm - b.distanceKm);
  return {
    method: 'haversine',
    aggregate: args.aggregate,
    note: 'Distanze in linea d\'aria: il percorso reale è più lungo (strade, rilievi, acqua).',
    ranked: kept.map((row, i) => ({
      rank: i + 1,
      id: row.c.id,
      name: row.c.name,
      distanceKm: round(row.distanceKm, 2),
      distances: row.distances.map((d) => ({ target: d.target, km: round(d.km, 2) })),
      capacity: row.c.capacity ?? null,
      capacityStatus: row.capacity,
      price: row.c.price ?? null,
      provider: row.c.provider ?? null,
    })),
    excluded: evaluated.flatMap((row) => {
      const reason = exclusion(row);
      return reason ? [{ id: row.c.id, reason }] : [];
    }),
  };
}

/** Registra il tool rank_by_proximity. */
export function registerProximity(server: McpServer, deps: ToolDeps): void {
  server.registerTool(
    'rank_by_proximity',
    {
      title: 'Ordina alloggi per vicinanza alle mete',
      description: DESCRIPTION,
      inputSchema: ProximityInput.shape,
      annotations: READ_ONLY_LOCAL,
    },
    async (args) => runTool('rank_by_proximity', deps.logger, () => rankByProximity(args)),
  );
}
