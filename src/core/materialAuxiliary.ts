import type { Doc } from './types';
import type { MaterialFaceEditResult } from './materialFaceCommon';
import { appendMaterialAuxiliaryGroup } from './materialCurveModel';
import { type MaterialAuxiliaryIntent, buildMaterialAuxiliary } from './materialOperations/auxiliary';

export {
  type MaterialAuxiliaryPoint, type MaterialAuxiliaryLine, type MaterialAuxiliaryOperation,
  type MaterialAuxiliaryIntent, type MaterialAuxiliaryBinding, materialAuxiliaryPoint,
  buildMaterialAuxiliary, bindMaterialAuxiliaryRecipe, resolveMaterialAuxiliaryRecipe,
} from './materialOperations/auxiliary';

export function editMaterialAuxiliary(doc: Doc, intent: MaterialAuxiliaryIntent): MaterialFaceEditResult {
  if (Object.hasOwn(intent ?? {}, 'parametric') && typeof intent.parametric !== 'boolean')
    throw new Error('材料辅助线：保存参数设置无效。');
  const { parametric: _, ...recipe } = intent ?? {};
  return intent?.parametric
    ? appendMaterialAuxiliaryGroup(doc, recipe)
    : buildMaterialAuxiliary(doc, recipe);
}
