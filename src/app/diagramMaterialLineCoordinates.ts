import {collinearOverlap, distance, interpolate, interpolateMaterialPoint, parameter, pointOnSegment, splitIntersections} from '../core/geometry';
import {pointBounds} from '../core/pointBounds';
import type {Doc, Point, Segment} from '../core/types';

export function splitDiagramMaterialLines(doc: Doc) {
  return splitIntersections(doc, false, interpolateMaterialPoint);
}

export function coveredBySegments(span: Segment, selected: Segment[], eps: number): boolean {
  const spans = selected.filter(s => collinearOverlap(span, s, eps)).map(s =>
    [parameter(s.a, span), parameter(s.b, span)].sort((a,b) => a-b)).sort((a,b) => a[0]-b[0]);
  const tolerance = eps / distance(span.a, span.b);
  let end = 0;
  for (const [lo,hi] of spans) {
    if (lo > end + tolerance) break;
    end = Math.max(hi,end);
  }
  return end >= 1 - tolerance;
}

/** A projected line may repaint an existing crease after several face clips have
 * mapped back to paper coordinates. Only a completely covered source crease
 * can supply its original coordinates, and each clip needs a unique owner. */
export function materialLineVertices(doc: Doc, edges: Segment[], eps: number): Map<string, Point | null> {
  const ink = edges.filter(edge => edge.assignment !== 'B');
  if (!ink.length) return new Map();
  const bounds = pointBounds(ink.flatMap(edge => [edge.a, edge.b]));
  const owners = new Map<Segment, Segment | null>();
  for (const source of doc.segments) {
    if (!['F','M','V','U'].includes(source.assignment) ||
        Math.max(source.a[0],source.b[0]) < bounds.minX-eps || Math.min(source.a[0],source.b[0]) > bounds.maxX+eps ||
        Math.max(source.a[1],source.b[1]) < bounds.minY-eps || Math.min(source.a[1],source.b[1]) > bounds.maxY+eps) continue;
    const overlaps = ink.filter(edge => collinearOverlap(source, edge, eps));
    if (!overlaps.length) continue;
    const whole = coveredBySegments(source, overlaps, eps);
    for (const edge of overlaps) {
      const finite = pointOnSegment(edge.a, source, eps) && pointOnSegment(edge.b, source, eps);
      owners.set(edge, !owners.has(edge) && whole && finite ? source : null);
    }
  }
  const anchors = new Map<string, Point | null>();
  const border = new Set(edges.filter(s => s.assignment === 'B').flatMap(s => [s.a.join(','), s.b.join(',')]));
  const paper = border.size ? doc.segments.filter(s => s.assignment === 'B') : [];
  for (const [edge, source] of owners) {
    if (!source) continue;
    for (const p of [edge.a, edge.b]) {
      const key = p.join(','), previous = anchors.get(key);
      const atA = distance(p, source.a) <= eps, atB = distance(p, source.b) <= eps;
      if (atA && atB) { anchors.set(key, null); continue; }
      const t = parameter(p, source);
      if (!atA && !atB && (t <= 0 || t >= 1)) { anchors.set(key, null); continue; }
      const point = atA ? source.a : atB ? source.b : interpolate(source.a, source.b, t);
      if (border.has(key)) {
        // A crease end can slide back to its exact CP position on a paper
        // edge. At a corner it must stay on both physical boundary segments.
        const sides = paper.filter(side => pointOnSegment(p, side, eps));
        if ((!atA && !atB) || !sides.length || !sides.every(side => pointOnSegment(point, side, 0))) {
          anchors.set(key, null);
          continue;
        }
      }
      if (previous === undefined) anchors.set(key, point);
      else if (previous && (previous[0] !== point[0] || previous[1] !== point[1])) anchors.set(key, null);
    }
  }
  return anchors;
}
