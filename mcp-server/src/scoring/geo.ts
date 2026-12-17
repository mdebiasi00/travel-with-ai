import type { CoordinatesT, PlaceT } from '../schemas/common.js';
import { HUB_TRANSFER } from './rules.js';

const EARTH_RADIUS_KM = 6371.0088;
const toRad = (deg: number): number => (deg * Math.PI) / 180;

/** Distanza in linea d'aria (formula dell'emisenoverso), in km. */
export function haversineKm(a: CoordinatesT, b: CoordinatesT): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Arrotonda a `decimals` cifre decimali. */
export const round =(value: number, decimals = 2): number => {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
};

const normalizeName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Distanza tra due luoghi se entrambi hanno coordinate, altrimenti null. */
export function placeDistanceKm(a: PlaceT, b: PlaceT): number | null {
  return a.coord && b.coord ? haversineKm(a.coord, b.coord) : null;
}

/** Due luoghi sono lo stesso nodo se hanno lo stesso codice, lo stesso nome o distano ≤ 500 m. */
export function isSameHub(a: PlaceT, b: PlaceT): boolean {
  if (a.code && b.code && a.code.toUpperCase() === b.code.toUpperCase()) return true;
  const km = placeDistanceKm(a, b);
  if (km !== null) return km <= HUB_TRANSFER.sameHubKm;
  return normalizeName(a.name) === normalizeName(b.name);
}
