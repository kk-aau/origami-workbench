// ExplOri 22.5, SEARCH-22.5 (9733600), src/engine/tree.py and database/tilings/faiss_cache.py.
export type TreeEdges = readonly (readonly [number, number, number])[];
export const CWKS_DIMENSION = 64;
const MODES = 32;

/** Root an undirected tree, preserving arbitrary safe integer labels without sparse allocations. */
function rootTree(edges: TreeEdges) {
  if (!Array.isArray(edges) || edges.length === 0) throw new Error('树至少需要一条边。');
  const ids = new Map<number, number>();
  const neighbors: { node: number; length: number }[][] = [];
  function index(id: number) {
    if (!Number.isSafeInteger(id) || id < 0) throw new Error('树的节点编号须为非负安全整数。');
    const found = ids.get(id);
    if (found !== undefined) return found;
    const next = neighbors.length;
    ids.set(id, next);
    neighbors.push([]);
    return next;
  }
  let total = 0;
  for (const edge of edges) {
    if (!Array.isArray(edge) || edge.length !== 3) throw new Error('树边需要两个端点和长度。');
    const [a, b, length] = edge;
    if (!Number.isFinite(length) || length <= 0) throw new Error('树边长度须为有限正数。');
    const u = index(a), v = index(b);
    if (u === v) throw new Error('树边不能连接同一个点。');
    neighbors[u].push({ node: v, length });
    neighbors[v].push({ node: u, length });
    // Match the catalogue's Python 3.11 sum in stored edge order. Even a one-ulp
    // change to the total can change ceil(length / target) and the entire CWKS.
    total += length;
  }
  if (!Number.isFinite(total) || total * 0.02 === 0) throw new Error('树的总长度超出数值范围。');
  const n = neighbors.length;
  const parent = new Int32Array(n).fill(-1);
  const order = [0];
  const lengths = new Float64Array(n);
  let merged = edges.length;
  for (let i = 0; i < order.length; i++) {
    const u = order[i];
    if (neighbors[u].length === 2) merged--;
    for (const { node, length } of neighbors[u]) {
      if (node === parent[u]) continue;
      if (node === 0 || parent[node] !== -1) throw new Error('树中存在环路或重复边。');
      parent[node] = u;
      lengths[node] = length;
      order.push(node);
    }
  }
  if (order.length !== n) throw new Error('树的所有节点必须连通。');
  return { parent, order, lengths, total, merged };
}

export function mergedEdges(edges: TreeEdges): number {
  return rootTree(edges).merged;
}

/** Subdivide first. Suppressing degree-two vertices here would change the finite element mesh. */
function buildMesh({ parent, order, lengths, total }: ReturnType<typeof rootTree>) {
  const target = total * 0.02;
  // Sum of ceil(length / target) is at most the original edge count plus 50.
  const capacity = order.length + 51;
  const up = new Int32Array(capacity);
  const conductance = new Float64Array(capacity);
  const mass = new Float64Array(capacity);
  const last = new Int32Array(order.length);
  let size = 1;
  for (let i = 1; i < order.length; i++) {
    const node = order[i];
    const parts = Math.max(1, Math.ceil(lengths[node] / target));
    const s = lengths[node] / parts / total;
    if (!(s / 2 > 0)) throw new Error('树边长度比例超出数值范围。');
    let p = last[parent[node]];
    for (let k = 0; k < parts; k++) {
      up[size] = p;
      conductance[size] = 1 / Math.max(s, 1e-7);
      mass[p] += s / 2;
      mass[size] += s / 2;
      p = size++;
    }
    last[node] = p;
  }
  return { up, conductance, mass, size };
}

/** Count eigenvalues by inertia of L − λM. Leaf-first LDLᵀ on a tree introduces no fill. */
function lowModes({ up, conductance, mass, size }: ReturnType<typeof buildMesh>) {
  const diagonal = new Float64Array(size);
  function count(lambda: number) {
    let negative = 0;
    for (let i = 0; i < size; i++) diagonal[i] = -lambda * mass[i];
    for (let i = size - 1; i > 0; i--) {
      const h = diagonal[i], c = conductance[i];
      // Use the right-hand limit at a singular pivot. Conductances are bounded by 1e7.
      const pivot = h === -c ? -1e-280 : h + c;
      if (pivot < 0) negative++;
      // c − c²/(c + h), with cancellation avoided for stiff short edges.
      diagonal[up[i]] += Math.abs(h) < c ? h * (c / pivot) : c - c * c / pivot;
    }
    return negative + (diagonal[0] <= 0 ? 1 : 0);
  }
  // Each interval is shared by all unresolved modes in it, including repeated eigenvalues.
  const values = new Float64Array(MODES);
  const end = Math.min(MODES + 1, size);
  let upper = 1;
  while (count(upper) < end) {
    upper *= 2;
    if (!Number.isFinite(upper)) throw new Error('无法确定树的特征值范围。');
  }
  function bisect(lo: number, hi: number, first: number, after: number) {
    const mid = lo + (hi - lo) / 2;
    if (mid === lo || mid === hi) {
      values.fill(mid, first - 1, after - 1);
      return;
    }
    const split = Math.min(after, Math.max(first, count(mid)));
    if (first < split) bisect(lo, mid, first, split);
    if (split < after) bisect(mid, hi, split, after);
  }
  bisect(0, upper, 1, end); // index 0 is the constant zero mode
  return values;
}

/** Mass-normalized cumulative wave kernel signature, with upstream float32 bucket rounding. */
export function treeProfile(edges: TreeEdges) {
  const tree = rootTree(edges);
  const values = lowModes(buildMesh(tree));
  const logs = values.filter(value => value > 1e-6).map(Math.log);
  const vector = new Float64Array(CWKS_DIMENSION);
  const step = (10 - 3) / (CWKS_DIMENSION - 1);
  const variance = 2 * (2 * step) ** 2;
  let cumulative = 0;
  for (let j = 0; j < vector.length; j++) {
    const energy = 3 + j * step;
    let bucket = 0;
    for (const log of logs) bucket += Math.exp(-((energy - log) ** 2) / variance);
    cumulative = Math.fround(cumulative + Math.fround(bucket));
    vector[j] = cumulative;
  }
  if (!(cumulative > 0)) throw new Error('树的频谱超出索引范围，无法可靠匹配。');
  for (let j = 0; j < vector.length; j++) vector[j] = Math.fround(vector[j] / cumulative);
  return { vector, edgeCount: tree.merged };
}

export function spectrum(edges: TreeEdges): Float64Array {
  return treeProfile(edges).vector;
}
