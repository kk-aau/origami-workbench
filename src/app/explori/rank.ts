import { CWKS_DIMENSION, treeProfile, type TreeEdges } from './spectral';

export { mergedEdges } from './spectral';

export type MatchCandidate = {
  id: string;
  vector: ArrayLike<number>;
  edges: number;
  hash: string;
};

export type Match = {
  id: string;
  score: number;
  distance: number;
  quality: 'excellent' | 'good' | 'fair' | 'weak' | 'poor';
};

function quality(score: number): Match['quality'] {
  if (score < -3.04) return 'excellent';
  if (score < -2) return 'good';
  if (score < -0.82) return 'fair';
  if (score < -0.49) return 'weak';
  return 'poor';
}

function positiveInteger(n: number) {
  return Number.isSafeInteger(n) && n > 0;
}

export function rankVector(
  vector: ArrayLike<number>, edgeCount: number, candidates: readonly MatchCandidate[],
  limit: number, pool: number,
): Match[] {
  if (!positiveInteger(edgeCount) || !positiveInteger(limit) || !positiveInteger(pool)) {
    throw new Error('树边数、结果数和精排数量须为正整数。');
  }
  if (vector?.length !== CWKS_DIMENSION || !Array.from(vector).every(Number.isFinite)) {
    throw new Error('查询树的频谱无效。');
  }

  // Exhaustive squared L2 search. Keep only indices and distances for the full library.
  const distances = new Float64Array(candidates.length);
  const order = new Uint32Array(candidates.length);
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    if (!candidate || typeof candidate.id !== 'string' || !candidate.id ||
        typeof candidate.hash !== 'string' || !candidate.hash || !positiveInteger(candidate.edges) ||
        candidate.vector?.length !== CWKS_DIMENSION) {
      throw new Error(`检索库第 ${i + 1} 条记录无效。`);
    }
    let d = 0;
    for (let j = 0; j < CWKS_DIMENSION; j++) {
      const value = candidate.vector[j];
      if (!Number.isFinite(value)) throw new Error(`候选 ${candidate.id} 的频谱无效。`);
      const delta = vector[j] - value;
      d += delta * delta;
    }
    if (!Number.isFinite(d)) throw new Error(`候选 ${candidate.id} 的距离超出数值范围。`);
    distances[i] = d;
    order[i] = i;
  }
  order.sort((a, b) => distances[a] - distances[b]);

  // SEARCH-22.5 database/tilings/query.py. Stable ties retain CWKS order, then input order.
  function score(i: number) {
    return Math.log10(Math.max(distances[i], 1e-6))
      + 1.85 * Math.abs(Math.log(candidates[i].edges / edgeCount));
  }
  if (pool > limit) {
    const top = order.subarray(0, pool);
    const scores = new Map<number, number>();
    for (const i of top) scores.set(i, score(i));
    top.sort((a, b) => scores.get(a)! - scores.get(b)!);
  }

  const seen = new Set<string>();
  const matches: Match[] = [];
  for (const i of order) {
    const { hash, id } = candidates[i];
    if (seen.has(hash)) continue;
    seen.add(hash);
    const value = score(i);
    matches.push({ id, score: value, distance: distances[i], quality: quality(value) });
    if (matches.length === limit) break;
  }
  return matches;
}

export function rank(
  query: TreeEdges, candidates: readonly MatchCandidate[], limit: number, pool: number,
): Match[] {
  const { vector, edgeCount } = treeProfile(query);
  return rankVector(vector, edgeCount, candidates, limit, pool);
}
