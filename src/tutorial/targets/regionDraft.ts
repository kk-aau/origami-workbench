import type {Point} from '../../core/types';
import {customGeometry, transform, type Affine} from './shapes';

export type DrawnRegion = {points: Point[]; closed: boolean};
export function regionPoints(value: string): Point[] {
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { return []; }
  if (!Array.isArray(parsed) || parsed.length > 1024 ||
      !parsed.every(row => Array.isArray(row) && row.length === 2 && row.every(Number.isFinite))) return [];
  return parsed as Point[];
}
const rounded = (p: Point): Point => [Number(p[0].toFixed(7)), Number(p[1].toFixed(7))];

/** Geometry is persisted in model space. Only the close affordance uses CSS pixels. */
export function drawRegion(shape: string, draft: DrawnRegion, start: Point, end: Point, dragged: boolean, matrix: Affine): DrawnRegion {
  const point = rounded(end);
  if (shape === 'guide-point') return {points: [point], closed: false};
  if (shape === 'polygon') {
    const points = draft.closed ? [] : draft.points;
    if (points.length >= 3) {
      const a = transform(points[0], matrix), b = transform(end, matrix);
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= 7) return {points, closed: true};
    }
    const last = points.at(-1);
    if (points.length >= 1024 || last && point[0] === last[0] && point[1] === last[1]) return draft;
    return {points: [...points, point], closed: false};
  }
  return {points: dragged ? [rounded(start), point] : draft.points.length === 1 ? [draft.points[0], point] : [point], closed: false};
}

export function previewRegion(shape: string, next: DrawnRegion): Point[][] {
  if (shape === 'polygon' && !next.closed) return next.points.map(p => [p]);
  if (next.points.length === 1) return [next.points];
  try { return customGeometry({shape, points: next.points, closed: true}); }
  catch { return []; }
}

export function regionPrompt(shape: string, draft: DrawnRegion) {
  if (shape === 'polygon' && !draft.closed) {
    return draft.points.length < 3 ? '逐点勾画，至少选择三个顶点' : '单击起点闭合多边形';
  }
  if (draft.points.length >= 2 || shape === 'viewport') return '';
  if (shape === 'circle') return draft.points.length ? '点击圆周确定半径' : '从圆心拖到圆周，或依次点两处';
  return draft.points.length ? '点击矩形的对角' : '拖出矩形，或依次点两个对角';
}
