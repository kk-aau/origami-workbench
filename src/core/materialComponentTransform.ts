import type { Doc } from './types';
import type { MaterialFaceEditResult } from './materialFaceCommon';
import { appendMaterialTransformGroup } from './materialCurveModel';
import {
  type MaterialComponentTransformIntent, buildMaterialComponentTransform,
} from './materialOperations/componentTransform';

export {
  type MaterialComponentTransformIntent, buildMaterialComponentTransform, bindMaterialSelection,
  resolveMaterialSelection,
} from './materialOperations/componentTransform';

export function transformMaterialComponents(doc: Doc, intent: MaterialComponentTransformIntent): MaterialFaceEditResult {
  if (Object.hasOwn(intent ?? {}, 'parametric') && typeof intent.parametric !== 'boolean')
    throw Error('保存参数设置必须为布尔值。');
  const { parametric: _, ...recipe } = intent ?? {};
  return intent?.parametric
    ? appendMaterialTransformGroup(doc, intent)
    : buildMaterialComponentTransform(doc, recipe);
}
