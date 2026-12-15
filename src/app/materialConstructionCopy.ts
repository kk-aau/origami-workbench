import type { Doc } from '../core/types';
import { appendMaterialConstructionCopyGroup } from '../core/materialCurveModel';
import {
  type MaterialConstructionCopyIntent, buildMaterialConstructionCopy,
} from '../core/materialOperations/constructionCopy';

export {
  type MaterialConstructionCopyIntent, selectionContainsMaterial, buildMaterialConstructionCopy,
  previewMaterialConstructionCopy,
} from '../core/materialOperations/constructionCopy';

export function constructMaterialCopy(doc: Doc, request: MaterialConstructionCopyIntent) {
  if (Object.hasOwn(request ?? {}, 'parametric') && typeof request.parametric !== 'boolean')
    throw Error('保存参数设置必须为布尔值。');
  const { parametric: _, ...recipe } = request ?? {};
  if (request?.parametric) {
    const r = appendMaterialConstructionCopyGroup(doc, recipe);
    return { ...r.copy!, doc: r.doc, descendants: r.descendants };
  }
  return buildMaterialConstructionCopy(doc, recipe);
}
