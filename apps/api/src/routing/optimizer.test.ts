import { describe, expect, it } from 'vitest';
import { optimizeTour, planRoutes, tourLength } from './optimizer';

const depot = { lat: -33.45, lng: -70.66 };
const pts = Array.from({ length: 30 }, (_, i) => ({ id: `o${i}`, lat: -33.45 + Math.sin(i * 7) * 0.1, lng: -70.66 + Math.cos(i * 3) * 0.1, packages: 1 }));

describe('optimizador de rutas', () => {
  it('mejora el orden original', () => {
    const t = optimizeTour(depot, pts);
    expect(t).toHaveLength(pts.length);
    expect(tourLength(depot, t)).toBeLessThan(tourLength(depot, pts));
  });
  it('reparte respetando capacidad y sin duplicar', () => {
    const r = planRoutes(depot, pts, [{ id: 'a', capacity: 12 }, { id: 'b', capacity: 12 }]);
    const all = r.routes.flatMap((x) => x.stops);
    expect(new Set(all).size).toBe(all.length);
    expect(r.routes.every((x) => x.stops.length <= 12)).toBe(true);
    expect(all.length + r.unassigned.length).toBe(30);
    expect(r.unassigned).toHaveLength(6);
  });
  it('balancea cuando sobra capacidad', () => {
    const r = planRoutes(depot, pts, [{ id: 'a', capacity: 60 }, { id: 'b', capacity: 60 }]);
    expect(r.routes.map((x) => x.stops.length)).toEqual([15, 15]);
    expect(r.unassigned).toHaveLength(0);
  });
});
