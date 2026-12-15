import type { Doc } from '../core/types';
import { appendMaterialConstructionMoveGroup } from '../core/materialCurveModel';
import {
  type MaterialConstructionMoveIntent, buildMaterialConstructionMove,
} from '../core/materialOperations/constructionMove';

export {
  type MaterialConstructionMoveIntent, previewMaterialConstructionMove,
  buildMaterialConstructionMove,
} from '../core/materialOperations/constructionMove';

/** Move complete components without replacing IDs or merging coincident banks.
 * CP and any verified FF use the exact same world reference-point formula. */
export function constructMaterialMove(doc: Doc, request: MaterialConstructionMoveIntent) {
  if (Object.hasOwn(request ?? {}, 'parametric') && typeof request.parametric !== 'boolean')
    throw new Error('材料定位移动失败：保存参数设置必须为布尔值。');
  const { parametric: _, ...recipe } = request ?? {};
  if (request?.parametric) {
    const r = appendMaterialConstructionMoveGroup(doc, recipe);
    return { ...r.locationMove!, doc: r.doc, descendants: r.descendants };
  }
  return buildMaterialConstructionMove(doc, recipe);
}
