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

export function registerProximity(server: McpServer, deps: ToolDeps): void {
  server.registerTool(
    'rank_by_proximity',
    {
      title: 'Ordina alloggi per vicinanza alle mete',
      description: DESCRIPTION,
      inputSchema: {
        targets: z.array(Target).min(1).max(20).describe('Mete da raggiungere dall\'alloggio'),
        candidates: z.array(Candidate).min(1).max(200).describe('Alloggi o luoghi da ordinare'),
        aggregate: z
          .enum(['average', 'nearest', 'farthest'])
          .default('average')
          .describe('Con più mete: media delle distanze, la meta più vicina o la più lontana'),
        maxKm: z.number().positive().max(1000).optional().describe('Esclude i candidati oltre questa distanza aggregata'),
        travellers: z.number().int().min(1).max(100).optional().describe('Persone da ospitare'),
      },
      annotations: READ_ONLY_LOCAL,
    },
    async (args) =>
      runTool('rank_by_proximity', deps.logger, () => {
        const excluded: { id: string; reason: string }[] = [];
        const rows = args.candidates.flatMap((c) => {
          const distances = args.targets.map((t) => ({ target: t.name, km: haversineKm(c.coord, t.coord) }));
          const kms = distances.map((d) => d.km);
          const distanceKm =
            args.aggregate === 'nearest'
              ? Math.min(...kms)
              : args.aggregate === 'farthest'
                ? Math.max(...kms)
                : kms.reduce((a, b) => a + b, 0) / kms.length;

          let capacityStatus: 'ok' | 'unknown' | 'not_requested' = 'not_requested';
          if (args.travellers !== undefined) {
            if (c.capacity === undefined) capacityStatus = 'unknown';
            else if (c.capacity < args.travellers) {
              excluded.push({ id: c.id, reason: `capacità ${c.capacity} < ${args.travellers} persone` });
              return [];
            } else capacityStatus = 'ok';
          }
          if (args.maxKm !== undefined && distanceKm > args.maxKm) {
            excluded.push({ id: c.id, reason: `a ${round(distanceKm, 1)} km, oltre il limite di ${args.maxKm} km` });
            return [];
          }
          return [
            {
              id: c.id,
              name: c.name,
              distanceKm: round(distanceKm, 2),
              distances: distances.map((d) => ({ target: d.target, km: round(d.km, 2) })),
              capacity: c.capacity ?? null,
              capacityStatus,
              price: c.price ?? null,
              provider: c.provider ?? null,
            },
          ];
        });

        rows.sort((a, b) => a.distanceKm - b.distanceKm);
        return {
          method: 'haversine',
          aggregate: args.aggregate,
          note: 'Distanze in linea d\'aria: il percorso reale è più lungo (strade, rilievi, acqua).',
          ranked: rows.map((r, i) => ({ rank: i + 1, ...r })),
          excluded,
        };
      }),
  );
}
