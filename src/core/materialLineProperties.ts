import type { Doc } from './types';
import { appendMaterialLinePropertiesGroup } from './materialCurveModel';
import { type MaterialLinePropertiesIntent, buildMaterialLineProperties } from './materialOperations/lineProperties';

export {
  type MaterialPropertyAssignment, type MaterialPropertyOperation,
  type MaterialLinePropertiesIntent, buildMaterialLineProperties,
} from './materialOperations/lineProperties';

export function editMaterialLineProperties(doc: Doc, intent: MaterialLinePropertiesIntent) {
  if (Object.hasOwn(intent ?? {}, 'parametric') && typeof intent.parametric !== 'boolean')
    throw new Error('材料折痕属性：保存参数设置必须为布尔值。');
  const { parametric: _, ...recipe } = intent ?? {};
  return intent?.parametric
    ? appendMaterialLinePropertiesGroup(doc, recipe)
    : buildMaterialLineProperties(doc, recipe);
}
