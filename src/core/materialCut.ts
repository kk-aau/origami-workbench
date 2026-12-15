import type { Doc } from './types';
import { appendMaterialTopologyGroup } from './materialCurveModel';
import { type MaterialCutIntent, type MaterialCutResult, buildMaterialCutGeometry } from './materialOperations/cut';

export { type MaterialCutIntent, type MaterialCutResult, buildMaterialCutGeometry } from './materialOperations/cut';

/** Split corner fans across the selected indexed hinges. Existing parallel
 * banks use faces_edges; endpoint equality never identifies their owners.
 * Faces keep their IDs and all CP/FF coordinates retain exact source values. */
export function cutMaterialEdges(doc: Doc, intent: MaterialCutIntent): MaterialCutResult {
  if (Object.hasOwn(intent ?? {}, 'parametric')) {
    if (typeof intent.parametric !== 'boolean')
      throw new Error('材料切开失败：保存参数设置必须为布尔值。');
    if (intent.parametric) {
      const r = appendMaterialTopologyGroup(doc, intent);
      return { doc: r.doc, descendants: r.descendants, ...r.cut! };
    }
    const { parametric: _, ...recipe } = intent;
    return buildMaterialCutGeometry(doc, recipe);
  }
  return buildMaterialCutGeometry(doc, intent);
}
