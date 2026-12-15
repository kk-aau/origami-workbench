import type { Doc } from './types';
import { appendMaterialTopologyGroup } from './materialCurveModel';
import { type MaterialJoinIntent, type MaterialJoinResult, buildMaterialJoinGeometry } from './materialOperations/join';

export {
  type MaterialJoinPair, type MaterialJoinIntent, type MaterialJoinResult,
  buildMaterialJoinGeometry,
} from './materialOperations/join';

/** Only the explicitly chosen banks are united; all CP coordinates are exact.
 * No endpoint snapping, automatic placement, or inferred extra seams. */
export function joinMaterialEdges(doc: Doc, intent: MaterialJoinIntent): MaterialJoinResult {
  if (Object.hasOwn(intent ?? {}, 'parametric')) {
    if (typeof intent.parametric !== 'boolean')
      throw new Error('材料粘合失败：保存参数设置必须为布尔值。');
    if (intent.parametric) {
      const r = appendMaterialTopologyGroup(doc, intent);
      return { doc: r.doc, descendants: r.descendants, ...r.join! };
    }
    const { parametric: _, ...recipe } = intent;
    return buildMaterialJoinGeometry(doc, recipe);
  }
  return buildMaterialJoinGeometry(doc, intent);
}
