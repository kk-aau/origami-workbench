import type { Doc } from './types';
import { appendMaterialCopyGroup } from './materialCurveModel';
import { type MaterialCopyIntent, type MaterialCopyResult, buildMaterialCopyComponents } from './materialOperations/copy';

export {
  type MaterialCopyPlacement, type MaterialCopyIntent, type MaterialCopyResult,
  buildMaterialCopyComponents, copyMaterialMappedComponents,
} from './materialOperations/copy';

export function copyMaterialComponents(doc: Doc, intent: MaterialCopyIntent): MaterialCopyResult {
  if (Object.hasOwn(intent ?? {}, 'parametric') && typeof intent.parametric !== 'boolean')
    throw new Error('材料复制失败：保存参数设置必须为布尔值。');
  const { parametric: _, ...recipe } = intent ?? {};
  if (intent?.parametric) {
    const r = appendMaterialCopyGroup(doc, recipe);
    return { ...r.copy!, doc: r.doc, descendants: r.descendants };
  }
  return buildMaterialCopyComponents(doc, recipe);
}
