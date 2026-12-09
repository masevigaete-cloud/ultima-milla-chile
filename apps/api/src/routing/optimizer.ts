import { haversineKm, Point } from '../common/geo';

export interface Stop extends Point { id: string; packages?: number }
export interface Vehicle { id: string; capacity: number }
export interface PlannedRoute { vehicleId: string; stops: string[]; distanceKm: number }

/** Distancia total de un recorrido desde el depósito (sin retorno). */
export function tourLength(depot: Point, stops: Point[]): number {
  let d = 0;
  let prev = depot;
  for (const s of stops) { d += haversineKm(prev, s); prev = s; }
  return d;
}

/** Vecino más cercano + mejora 2-opt. Suficiente para rutas de ~100 paradas en el MVP. */
export function optimizeTour<T extends Point>(depot: Point, stops: T[]): T[] {
  if (stops.length < 3) return [...stops];
  const left = [...stops];
  const tour: T[] = [];
  let cur: Point = depot;
  while (left.length) {
    let bi = 0;
    let bd = Infinity;
    left.forEach((s, i) => { const d = haversineKm(cur, s); if (d < bd) { bd = d; bi = i; } });
    cur = left[bi];
    tour.push(left.splice(bi, 1)[0]);
  }
  let improved = true;
  let iter = 0;
  while (improved && iter++ < 50) {
    improved = false;
    for (let i = 0; i < tour.length - 1; i++) {
      for (let k = i + 1; k < tour.length; k++) {
        const a = i === 0 ? depot : tour[i - 1];
        const b = tour[i];
        const c = tour[k];
        const d = tour[k + 1];
        const before = haversineKm(a, b) + (d ? haversineKm(c, d) : 0);
        const after = haversineKm(a, c) + (d ? haversineKm(b, d) : 0);
        if (after + 1e-9 < before) {
          const rev = tour.slice(i, k + 1).reverse();
          tour.splice(i, rev.length, ...rev);
          improved = true;
        }
      }
    }
  }
  return tour;
}

/**
 * Reparte paradas entre vehículos por barrido angular alrededor del depósito (sweep),
 * respetando capacidad en bultos, y optimiza cada ruta. Devuelve también las paradas que no cupieron.
 */
export function planRoutes(depot: Point, stops: Stop[], vehicles: Vehicle[]): { routes: PlannedRoute[]; unassigned: string[] } {
  const angle = (s: Point) => Math.atan2(s.lat - depot.lat, s.lng - depot.lng);
  const sorted = [...stops].sort((a, b) => angle(a) - angle(b));
  const totalCap = vehicles.reduce((a, v) => a + v.capacity, 0);
  const totalLoad = stops.reduce((a, s) => a + (s.packages ?? 1), 0);
  const routes: PlannedRoute[] = [];
  const unassigned: string[] = [];
  let idx = 0;
  vehicles.forEach((v, vi) => {
    // Balancea la carga: cada vehículo toma su parte proporcional, sin pasar su capacidad.
    const remainingVehicles = vehicles.length - vi;
    const remainingLoad = sorted.slice(idx).reduce((a, s) => a + (s.packages ?? 1), 0);
    const target = Math.min(v.capacity, Math.ceil(remainingLoad / remainingVehicles), totalCap >= totalLoad ? v.capacity : Infinity);
    const mine: Stop[] = [];
    let load = 0;
    while (idx < sorted.length && load + (sorted[idx].packages ?? 1) <= target) {
      load += sorted[idx].packages ?? 1;
      mine.push(sorted[idx++]);
    }
    if (!mine.length) return;
    const tour = optimizeTour(depot, mine);
    routes.push({ vehicleId: v.id, stops: tour.map((s) => s.id), distanceKm: Math.round(tourLength(depot, tour) * 10) / 10 });
  });
  while (idx < sorted.length) unassigned.push(sorted[idx++].id);
  return { routes, unassigned };
}
