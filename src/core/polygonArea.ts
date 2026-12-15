import type {Point} from './types';

export function polygonArea(points: Point[]): number {
  if (!points.length) return 0;
  // An absolute-coordinate shoelace sum can subtract two ~1e12 products
  // for a perfectly resolved small face. Keep the signed area local instead.
  const [x, y] = points[0];
  let sum = 0, correction = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    const term = (p[0] - x) * (q[1] - y) - (q[0] - x) * (p[1] - y);
    const adjusted = term - correction, next = sum + adjusted;
    correction = (next - sum) - adjusted; sum = next;
  }
  return sum / 2;
}
