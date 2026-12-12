import {
  buildFold, collinearOverlap, distance, epsilonFor, interpolate, interpolateMaterialPoint, parameter, pointOnSegment,
  polygonArea, segmentIntersection,
} from '../core/geometry';
import {materialPointInside} from '../core/materialTraceGeometry';
import {pointBounds} from '../core/pointBounds';
import type {Doc, Point, Segment} from '../core/types';
import {swapGeneratedLines} from './drawingSwap';
import {closedSinkRim} from './diagramClosedSink';
import {coveredBySegments, materialLineVertices, splitDiagramMaterialLines} from './diagramMaterialLineCoordinates';

/** After splitting crossings and merging matching overlaps, a simple contour
 * is one connected cycle. Never guess missing edges from the selected faces. */
function orderedRing(edges: Segment[], eps: number, allowOpen = false): Point[] | undefined {
  const neighbors = new Map<string, Point[]>();
  for (const {a, b} of edges) {
    for (const [point, other] of [[a, b], [b, a]]) {
      const key = point.join(',');
      const adjacent = neighbors.get(key);
      if (adjacent) adjacent.push(other);
      else neighbors.set(key, [other]);
    }
  }
  if (edges.length < 3 || [...neighbors.values()].some(row => row.length !== 2)) {
    if (allowOpen && edges.length && [...neighbors.values()].every(row => row.length <= 2)) {
      // A separate trace on B can select a side. Independent crease paths,
      // e.g. two cut-off corners, do not identify a single sink in between.
      const fold = edges.find(s => s.assignment !== 'B')!;
      const pending = [fold.a], visited = new Set<string>();
      while (pending.length) {
        const key = pending.pop()!.join(',');
        if (visited.has(key)) continue;
        visited.add(key);
        pending.push(...neighbors.get(key)!);
      }
      if (edges.some(s => s.assignment !== 'B' && !visited.has(s.a.join(',')))) {
        throw new Error('沉折出现多条分开的折线，请沿纸边连接成一个闭合轮廓，或分别绘制各个沉口。');
      }
      return undefined;
    }
    throw new Error('沉折线必须在所选纸面上围成一个闭合轮廓，请调整选面范围或线的端点。');
  }
  const ring = [edges[0].a];
  const start = ring[0].join(',');
  let last = start;
  let current = edges[0].b;
  while (current.join(',') !== start) {
    ring.push(current);
    const key = current.join(',');
    const [a, b] = neighbors.get(key)!;
    current = a.join(',') === last ? b : a;
    last = key;
  }
  if (ring.length !== edges.length || Math.abs(polygonArea(ring)) <= eps * eps) {
    throw new Error('沉折映射应围成一个有面积的闭合区域，请检查是否选中了多个轮廓。');
  }
  return ring;
}

type SelectedPaperEdges = () => Segment[];

/** Split both kinds of ink on one coordinate grid. B owns any shared span.
 * Keep whether the user traced it so they can specify either side explicitly. */
function paperEdgeContour(doc: Doc, clips: Segment[], paper: Segment[], eps: number, selectedEdges?: SelectedPaperEdges) {
  const sources = [...paper,...clips];
  const planar = splitDiagramMaterialLines({name:doc.name,paper:doc.paper,segments:sources.map((s,i) =>
    ({...s,id:String(i),assignment:'B',angle:0}))});
  const drawn = new Set<string>();
  const parts = planar.segments.map(({a,b},i) => {
    const ids = planar.sourceIds[i].map(Number), strokes = ids.filter(n=>n>=paper.length);
    const id = `sink-outline:${i}`;
    if (strokes.length) drawn.add(id);
    const original = sources[ids[0]];
    if (original.assignment!=='B' && strokes.some(n=>sources[n].assignment!==original.assignment||sources[n].angle!==original.angle)) {
      throw new Error('沉折的重合线段赋型或角度冲突。');
    }
    return {...original,id,a,b};
  });
  const folds = parts.filter(s=>s.assignment!=='B'), traced = parts.filter(s=>drawn.has(s.id));
  if (!folds.length) throw new Error('沉折需要至少一段在纸面内的峰线或谷线，不能只描纸边。');
  // A line across a concave notch or hole cannot bound a material sink.
  for (const s of folds) {
    const [x,y] = interpolate(s.a,s.b,.5);
    let inside = false;
    for (const {a,b} of paper) if ((a[1]>y)!==(b[1]>y) && x < a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1])) inside = !inside;
    if (!inside) throw new Error('沉折线越过了真实纸边，请将笔画留在纸面内。');
  }
  const explicit = orderedRing(traced,eps,true);
  if (explicit) return {ring:explicit,edges:traced,folds};
  const {graph,edgeSourceIds} = buildFold({name:doc.name,paper:doc.paper,segments:parts});
  const byId = new Map(parts.map(s=>[s.id,s]));
  const candidates = (graph.faces_edges??[]).flatMap((indices,f) => {
    const vertices = graph.faces_vertices![f];
    if (new Set(vertices).size!==vertices.length) return [];
    const edges = indices.map(e=>byId.get(edgeSourceIds[e][0])!);
    if (edges.filter(s=>drawn.has(s.id)).length!==drawn.size) return [];
    const ring = vertices.map(v=>graph.vertices_coords[v]), area = Math.abs(polygonArea(ring));
    return area>eps*eps?[{ring,edges,area}]:[];
  });
  if (!candidates.length) throw new Error('沉折线须自行闭合，或沿所选纸面画到真实纸边以围成一个沉口。');
  if (candidates.length>1 && selectedEdges) {
    const selected = selectedEdges();
    const scoped = candidates.filter(option => option.edges.filter(s=>s.assignment==='B').every(s=>coveredBySegments(s,selected,eps)));
    if (scoped.length===1) return {...scoped[0],folds};
  }
  candidates.sort((a,b)=>a.area-b.area);
  if (candidates.length>1) {
    const perimeter = candidates[0].edges.reduce((sum,s)=>sum+distance(s.a,s.b),0);
    if (candidates[1].area-candidates[0].area<=eps*perimeter) {
      throw new Error('纸边两侧围成的区域等大，请沿要沉折的一侧补画一段纸边。');
    }
  }
  return {...candidates[0],folds};
}

function insidePieces(crease: Segment, edges: Segment[], ring: Point[], eps: number): Segment[] {
  const length = distance(crease.a, crease.b);
  if (length <= eps) return [];
  const cuts = [0, 1];
  for (const edge of edges) {
    const hit = segmentIntersection(crease, edge, eps);
    if (hit) cuts.push(Math.max(0, Math.min(1, hit.t)));
    else if (collinearOverlap(crease, edge, eps)) {
      for (const p of [edge.a, edge.b]) {
        const t = parameter(p, crease);
        if (t > 0 && t < 1) cuts.push(t);
      }
    }
  }
  cuts.sort((a, b) => a - b);
  const result: Segment[] = [];
  let lo = 0;
  for (const hi of cuts) {
    if ((hi - lo) * length <= eps) continue;
    const middle = interpolate(crease.a, crease.b, (lo + hi) / 2);
    // A rim-coincident interval takes the pen's mapped assignment. This also
    // covers sub-epsilon differences left by inverse projection on two faces.
    if (!edges.some(edge => pointOnSegment(middle, edge, eps)) && materialPointInside(middle, ring)) {
      result.push(lo === 0 && hi === 1 ? crease : {
        ...crease, id: `${crease.id}~sink-${result.length}`,
        a: interpolateMaterialPoint(crease.a, crease.b, lo), b: interpolateMaterialPoint(crease.a, crease.b, hi),
      });
    }
    lo = hi;
  }
  return result;
}

/** Produce only the strokes to overlay on the baseline CP. Input rim pieces
 * carry the main stroke's assignment already converted to each material side. */
export function buildDiagramSinkSegments(baseline: Doc, mappedRim: readonly Segment[], selectedEdges?: SelectedPaperEdges,
  sinkCreases?:readonly Pick<Segment,'a'|'b'>[]): Segment[] {
  if(sinkCreases&&!sinkCreases.length)throw new Error('请先点击需要保留的闭合线段。');
  if (mappedRim.some(s => s.assignment !== 'M' && s.assignment !== 'V')) {
    throw new Error('沉折边界请使用谷线或峰线。');
  }
  const eps = epsilonFor(baseline);
  // Multiple material-face clips can describe the same source stroke. Give
  // each clip its own input identity; planarization compares the actual CP
  // coverage, signed angle and assignment before collapsing duplicates.
  const clips = mappedRim.map((s, i) => ({...s, id: `sink:${i}:${s.id}`}));
  const paper = baseline.segments.filter(s=>s.assignment==='B');
  const touchesPaper = clips.some(s=>paper.some(b=>segmentIntersection(s,b,eps)||collinearOverlap(s,b,eps)));
  const interiorEdges = touchesPaper ? [] : splitDiagramMaterialLines({name: '沉折边界', paper: baseline.paper, segments: clips}).segments;
  const contour = touchesPaper ? paperEdgeContour(baseline,clips,paper,eps,selectedEdges)
    : {ring:orderedRing(interiorEdges,eps)!,edges:interiorEdges,folds:interiorEdges};
  const anchors=materialLineVertices(baseline,contour.edges,eps);
  const materialPoint=(p:Point)=>anchors.get(p.join(','))??p;
  const materialEdge=(edge:Segment)=>({...edge,a:materialPoint(edge.a),b:materialPoint(edge.b)});
  const ring=contour.ring.map(materialPoint);
  const edges=contour.edges.map(materialEdge);
  const seams:Segment[]=(sinkCreases??[]).map(({a,b},i)=>({id:`sink-seam:${i}`,a,b,assignment:'B',angle:0}));
  const rim=seams.length?closedSinkRim(baseline,ring,edges,seams):contour.folds.map(materialEdge);
  const bounds = pointBounds(ring);
  const inside: Segment[] = [];
  for (const crease of baseline.segments) {
    if (crease.assignment !== 'M' && crease.assignment !== 'V') continue;
    if (Math.max(crease.a[0], crease.b[0]) < bounds.minX - eps ||
        Math.min(crease.a[0], crease.b[0]) > bounds.maxX + eps ||
        Math.max(crease.a[1], crease.b[1]) < bounds.minY - eps ||
        Math.min(crease.a[1], crease.b[1]) > bounds.maxY + eps) continue;
    const protectedSpans=seams.filter(span=>collinearOverlap(crease,span,eps));
    for (const part of insidePieces(crease, protectedSpans.length?[...edges,...protectedSpans]:edges, ring, eps)) inside.push(part);
  }
  return [...rim, ...swapGeneratedLines(inside, true)];
}
