import {collinearOverlap, distance, parameter, segmentIntersection} from '../core/geometry';
import {overlappingSegmentPairs} from '../core/segmentPairs';
import type {Assignment, FoldGraph, Point, Segment} from '../core/types';
import type {PixelEvidence, PixelSession, PixelTensor} from './cpDetectPixelInference';

const SIZE = 1024, INSET = 32, SPAN = SIZE - 2 * INSET;
const TILE = 512, HALO = 64, STRIDE = TILE - 2 * HALO, PIXELS = TILE * TILE;
// 两块有效区正好覆盖缩小后的纸面，纸外仍保留与原图相同的边距。
const SCALE = 2 * STRIDE / SPAN, RASTER = 2 * (STRIDE + INSET);
const validImage = (image: ImageData) =>
  image.width === SIZE && image.height === SIZE && image.data.length === 4 * SIZE * SIZE;

function bilinear(data: ArrayLike<number>, width: number, channels: number, c: number, u: number, v: number) {
  const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y;
  const i = (y * width + x) * channels + c, j = i + width * channels;
  return (1 - fy) * ((1 - fx) * data[i] + fx * data[i + channels])
    + fy * ((1 - fx) * data[j] + fx * data[j + channels]);
}

/** 复用内置模型的会话。缩放视图只提供折痕场，不从中选顶点、改辅助线或移动纸边。 */
export async function supplementEvidence(
  session: PixelSession,
  tensor: (data: Float32Array, dims: number[]) => PixelTensor,
  image: ImageData,
  evidence: PixelEvidence,
  onTile?: (done: number, total: number) => void,
): Promise<PixelEvidence> {
  if (!validImage(image) || evidence.crease.length !== SIZE ** 2 || evidence.auxiliary.length !== SIZE ** 2) {
    throw new Error('补线复核的矫正图与折痕场尺寸不匹配。');
  }
  const inputName = session.inputNames[0];
  if (!inputName || !session.outputNames.includes('vertices')) throw new Error('补线复核缺少像素模型输入或输出。');
  const begin = performance.now();
  const small = new Float32Array(RASTER ** 2);
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const input = new Float32Array(3 * PIXELS).fill(1);
    const x0 = tx * STRIDE + INSET - HALO, y0 = ty * STRIDE + INSET - HALO;
    for (let y = 0; y < TILE; y++) {
      const sy = (y + y0 - INSET) / SCALE + INSET;
      if (sy < 0 || sy >= SIZE - 1) continue;
      for (let x = 0; x < TILE; x++) {
        const sx = (x + x0 - INSET) / SCALE + INSET;
        if (sx < 0 || sx >= SIZE - 1) continue;
        for (let c = 0; c < 3; c++) {
          input[c * PIXELS + y * TILE + x] = bilinear(image.data, SIZE, 4, c, sx, sy) / 255;
        }
      }
    }
    const feed = tensor(input, [1, 3, TILE, TILE]);
    let outputs: Record<string, PixelTensor> | undefined;
    try {
      outputs = await session.run({[inputName]: feed});
      const output = outputs.vertices;
      if (!output || output.dims.join(',') !== [1, 5, TILE, TILE].join(',') || output.data.length !== 5 * PIXELS) {
        throw new Error('补线复核的模型输出尺寸无效。');
      }
      // 只拼接各块独占的有效区和纸外边距，重叠区只用于推理上下文。
      const logits = output.data;
      for (let y = ty ? HALO : HALO - INSET; y < HALO + STRIDE + ty * INSET; y++) {
        for (let x = tx ? HALO : HALO - INSET; x < HALO + STRIDE + tx * INSET; x++) {
          const value = logits[3 * PIXELS + y * TILE + x];
          if (!Number.isFinite(value)) throw new Error('补线复核的折痕场包含无效数值。');
          small[(y + y0) * RASTER + x + x0] = 1 / (1 + Math.exp(-value));
        }
      }
    } finally {
      feed.dispose();
      if (outputs) for (const output of Object.values(outputs)) output.dispose();
    }
    onTile?.(2 * ty + tx + 1, 4);
  }
  const crease = new Float32Array(SIZE ** 2);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const value = bilinear(small, RASTER, 1, 0, (x - INSET) * SCALE + INSET, (y - INSET) * SCALE + INSET);
    const index = y * SIZE + x;
    crease[index] = Math.max(evidence.crease[index], value);
  }
  return {...evidence, crease, tiles: evidence.tiles + 4, inferenceMs: evidence.inferenceMs + (performance.now() - begin)};
}

// 端点附近可能有其他分支。沿线每像素采样，比较中心、法向窄带和带外底色，
// 防止相邻的反色线、错位平行线、大片色块或断口被误认为新增山谷线。
function supported({data}: ImageData, a: Point, b: Point, sign: number) {
  const length = distance(a, b);
  if (length < 14) return false;
  const dx = (b[0] - a[0]) / length, dy = (b[1] - a[1]) / length;
  let samples = 0, center = 0, opposite = 0, votes = 0, clear = 0, misses = 0, gap = 0;
  for (let t = 3.5; t < length - 3; t++) {
    const x = a[0] + dx * t, y = a[1] + dy * t;
    const ink = (offset: number) => {
      const i = 4 * (Math.round(y + dx * offset) * SIZE + Math.round(x - dy * offset));
      return sign * (data[i] - data[i + 2]) * data[i + 3] / 255;
    };
    samples++;
    let best = ink(0), peak = best;
    if (best > 50) center++;
    if (best < -50) opposite++;
    for (const offset of [-1, 1, -2, 2]) {
      const value = ink(offset);
      peak = Math.max(peak, value);
      if (Math.abs(value) > Math.abs(best)) best = value;
    }
    if (best > 50) votes++;
    if (ink(-4) <= 50 && ink(4) <= 50) clear++;
    if (peak > 50) gap = 0;
    else {
      misses++;
      if (++gap > 2) return false;
    }
  }
  return misses <= samples * .05 && votes >= samples * .85 && center >= samples * .5
    && opposite <= samples * .1 && clear >= samples * .6;
}

function readGraph(json: string) {
  const graph: FoldGraph = JSON.parse(json);
  const {vertices_coords: coords, edges_vertices: edges, edges_assignment: assignments, edges_foldAngle: angles} = graph;
  if (!Array.isArray(coords) || !Array.isArray(edges) || !Array.isArray(assignments) ||
      assignments.length !== edges.length || (angles !== undefined && (!Array.isArray(angles) || angles.length !== edges.length))) return;
  const points: Point[] = [];
  for (const p of coords) {
    if (!Array.isArray(p) || p.length !== 2 || !p.every(x => Number.isFinite(x) && x >= 0 && x <= 1)) return;
    points.push([p[0] * SPAN + INSET, p[1] * SPAN + INSET]);
  }
  const segments = new Map<string, Segment>();
  for (const [i, pair] of edges.entries()) {
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(v => Number.isInteger(v) && points[v])) return;
    const [u, v] = pair, a = points[u], b = points[v];
    const id = u < v ? u + '-' + v : v + '-' + u;
    const assignment = assignments[i] as Assignment, angle = angles?.[i] ?? null;
    if (segments.has(id) || distance(a, b) < 1e-6 || !['B', 'M', 'V', 'F', 'U', 'A'].includes(assignment) ||
        (angle !== null && !Number.isFinite(angle))) return;
    segments.set(id, {id, a, b, assignment, angle});
  }
  return {points, segments};
}

function planar(segments: Segment[], points: Point[]) {
  // 把顶点也放入已有的包围盒索引，防止补线越过未连接的交点。
  const boxes = [...segments, ...points.map(p => ({a: p, b: p}))];
  for (const [i, j] of overlappingSegmentPairs(boxes, 1)) {
    const s = segments[i], other = segments[j];
    if (!s) {
      // 与 pixelVertices 的排重尺度一致，不能把两个索引挤成同一个像素峰。
      if (distance(boxes[i].a, boxes[j].a) < 1) return false;
      continue;
    }
    if (other) {
      if (collinearOverlap(s, other)) return false;
      if (s.a !== other.a && s.a !== other.b && s.b !== other.a && s.b !== other.b &&
          segmentIntersection(s, other)) return false;
    } else {
      const p = boxes[j].a;
      if (p === s.a || p === s.b) continue;
      const t = parameter(p, s);
      if (t > 0 && t < 1 && Math.hypot(p[0] - s.a[0] - t * (s.b[0] - s.a[0]),
          p[1] - s.a[1] - t * (s.b[1] - s.a[1])) < 1) return false;
    }
  }
  return true;
}

/** 只接受同一组顶点上的纯增量。原边按端点索引校验，禁止按相近坐标重配。 */
export function validateSupplement(image: ImageData, originalFold: string, candidateFold: string, additions?: number[]): number {
  if (!validImage(image)) return 0;
  let before, after;
  try {
    before = readGraph(originalFold);
    after = readGraph(candidateFold);
  } catch { return 0; }
  if (!before || !after || before.points.length !== after.points.length || before.segments.size >= after.segments.size) return 0;
  const side = (x: number) => x === INSET || x === SIZE - INSET ? x : null;
  for (const [i, p] of before.points.entries()) {
    const q = after.points[i];
    if (distance(p, q) >= 1 || side(p[0]) !== side(q[0]) || side(p[1]) !== side(q[1])) return 0;
  }
  for (const [key, edge] of before.segments) {
    const match = after.segments.get(key);
    if (!match || match.assignment !== edge.assignment || match.angle !== edge.angle) return 0;
  }
  for (const [key, {a, b, assignment, angle}] of after.segments) {
    if (before.segments.has(key)) continue;
    if (assignment !== 'M' && assignment !== 'V') return 0;
    const sign = assignment === 'M' ? 1 : -1;
    if ((angle !== null && angle !== -180 * sign) || !supported(image, a, b, sign) || !supported(image, b, a, sign)) return 0;
  }
  if (!planar([...after.segments.values()], after.points)) return 0;
  if (additions) {
    let i=0;
    for (const key of after.segments.keys()) {
      if (!before.segments.has(key)) additions.push(i);
      i++;
    }
  }
  return after.segments.size-before.segments.size;
}
