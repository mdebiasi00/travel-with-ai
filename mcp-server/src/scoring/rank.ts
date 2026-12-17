import { z } from 'zod';
import type { JourneyEvaluation } from './evaluate.js';
import { round } from './geo.js';

export const Weights = z
  .object({
    price: z.number().min(0).max(1).describe('Peso del prezzo (più basso è meglio)'),
    duration: z.number().min(0).max(1).describe('Peso della durata (più breve è meglio)'),
    stress: z.number().min(0).max(1).describe('Peso dello stress (più basso è meglio)'),
    comfort: z.number().min(0).max(1).describe('Peso del comfort (più alto è meglio)'),
    novelty: z.number().min(0).max(1).describe('Peso dell\'originalità dei mezzi (più alta è meglio)'),
  })
  .refine((w) => w.price + w.duration + w.stress + w.comfort + w.novelty > 0, 'Almeno un peso deve essere > 0')
  .describe('Pesi personalizzati 0-1; vengono normalizzati');

export type WeightsT = z.infer<typeof Weights>;

export const PROFILES = {
  cheapest: { label: 'Più economica', weights: { price: 0.7, duration: 0.1, stress: 0.1, comfort: 0.1, novelty: 0 } },
  balanced: { label: 'Via di mezzo', weights: { price: 0.35, duration: 0.25, stress: 0.2, comfort: 0.2, novelty: 0 } },
  comfort: { label: 'Più comoda', weights: { price: 0.1, duration: 0.2, stress: 0.3, comfort: 0.4, novelty: 0 } },
  premium: { label: 'Fascia alta (prezzo ignorato)', weights: { price: 0, duration: 0.2, stress: 0.3, comfort: 0.5, novelty: 0 } },
  fastest: { label: 'Più veloce', weights: { price: 0.1, duration: 0.7, stress: 0.15, comfort: 0.05, novelty: 0 } },
  low_stress: { label: 'Meno stress', weights: { price: 0.1, duration: 0.1, stress: 0.6, comfort: 0.2, novelty: 0 } },
  adventurous: { label: 'Avventurosa', weights: { price: 0.2, duration: 0, stress: 0.1, comfort: 0, novelty: 0.7 } },
} as const satisfies Record<string, { label: string; weights: WeightsT }>;

export type ProfileName = keyof typeof PROFILES;
export const PROFILE_NAMES = Object.keys(PROFILES) as [ProfileName, ...ProfileName[]];

/** Le opzioni sconsigliate restano in classifica ma con il punteggio ridotto. */
const NOT_RECOMMENDED_PENALTY = 0.6;

export interface RankingEntry {
  rank: number;
  journeyId: string;
  score: number;
  verdict: string;
}

export interface ProfileRanking {
  profile: string;
  label: string;
  weights: WeightsT;
  ranking: RankingEntry[];
  excluded: { journeyId: string; reason: string }[];
}

type Metric = 'price' | 'duration' | 'stress' | 'comfort' | 'novelty';
const LOWER_IS_BETTER: Record<Metric, boolean> = {
  price: true,
  duration: true,
  stress: true,
  comfort: false,
  novelty: false,
};

function metricValue(e: JourneyEvaluation, metric: Metric): number {
  switch (metric) {
    case 'price':
      return e.price.total ?? Number.NaN;
    case 'duration':
      return e.summary.durationMinutes;
    case 'stress':
      return e.stress.score;
    case 'comfort':
      return e.comfort.score;
    case 'novelty':
      return e.novelty;
  }
}

/** Normalizzazione min-max: 1 = migliore del gruppo, 0 = peggiore. */
function goodness(value: number, min: number, max: number, lowerIsBetter: boolean): number {
  if (max === min) return 1;
  const t = (value - min) / (max - min);
  return lowerIsBetter ? 1 - t : t;
}

function exclusionReason(e: JourneyEvaluation, weights: WeightsT): string | undefined {
  if (e.feasibility.verdict === 'not_feasible') return 'non fattibile';
  if (weights.price > 0 && !e.price.complete) {
    return 'prezzo incompleto: non confrontabile, vedi price.missingPrices per i link di verifica';
  }
  return undefined;
}

interface Scored {
  e: JourneyEvaluation;
  score: number;
}

/** Punteggio 0-100 di ogni candidata: media pesata delle metriche normalizzate sul gruppo. */
function scoreCandidates(candidates: readonly JourneyEvaluation[], weights: WeightsT): Scored[] {
  const metrics = (Object.keys(LOWER_IS_BETTER) as Metric[]).filter((m) => weights[m] > 0);
  const ranges = Object.fromEntries(
    metrics.map((m) => {
      const values = candidates.map((e) => metricValue(e, m));
      return [m, { min: Math.min(...values), max: Math.max(...values) }];
    }),
  ) as Record<Metric, { min: number; max: number }>;
  const weightSum = metrics.reduce((sum, m) => sum + weights[m], 0);

  return candidates.map((e) => {
    const weighted = metrics.reduce(
      (sum, m) => sum + weights[m] * goodness(metricValue(e, m), ranges[m].min, ranges[m].max, LOWER_IS_BETTER[m]),
      0,
    );
    const penalty = e.feasibility.verdict === 'not_recommended' ? NOT_RECOMMENDED_PENALTY : 1;
    return { e, score: ((100 * weighted) / weightSum) * penalty };
  });
}

const compareScored = (a: Scored, b: Scored): number =>
  b.score - a.score ||
  (a.e.price.total ?? Infinity) - (b.e.price.total ?? Infinity) ||
  a.e.summary.durationMinutes - b.e.summary.durationMinutes;

/** Classifica per un profilo di pesi. Escluse le opzioni non fattibili e, se il prezzo pesa, quelle senza prezzo completo. */
export function rankForProfile(
  evaluations: readonly JourneyEvaluation[],
  profile: string,
  label: string,
  weights: WeightsT,
): ProfileRanking {
  const excluded = evaluations.flatMap((e) => {
    const reason = exclusionReason(e, weights);
    return reason ? [{ journeyId: e.journeyId, reason }] : [];
  });
  const candidates = evaluations.filter((e) => exclusionReason(e, weights) === undefined);
  const scored = scoreCandidates(candidates, weights).sort(compareScored);

  return {
    profile,
    label,
    weights,
    ranking: scored.map(({ e, score }, i) => ({
      rank: i + 1,
      journeyId: e.journeyId,
      score: round(score, 1),
      verdict: e.feasibility.label,
    })),
    excluded,
  };
}

/** Opzioni non dominate su (prezzo, durata, stress): nessun'altra è migliore o uguale su tutti e tre. */
export function paretoOptimal(evaluations: readonly JourneyEvaluation[]): string[] {
  const pool = evaluations.filter((e) => e.feasibility.verdict !== 'not_feasible' && e.price.complete);
  const dims = (e: JourneyEvaluation): [number, number, number] => [
    e.price.total ?? Infinity,
    e.summary.durationMinutes,
    e.stress.score,
  ];
  return pool
    .filter((a) => {
      const da = dims(a);
      return !pool.some((b) => {
        if (b === a) return false;
        const db = dims(b);
        return db.every((v, i) => v <= da[i]!) && db.some((v, i) => v < da[i]!);
      });
    })
    .map((e) => e.journeyId);
}
