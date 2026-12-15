import type { Doc } from './types';
import type { MaterialFaceEditResult } from './materialFaceCommon';
import { appendMaterialReferenceFaceGroup } from './materialCurveModel';
import { type MaterialReferenceFaceIntent, buildMaterialReferenceFace } from './materialOperations/referenceFace';

export { type MaterialReferenceFaceIntent, buildMaterialReferenceFace } from './materialOperations/referenceFace';

export function editMaterialReferenceFace(doc: Doc, intent: MaterialReferenceFaceIntent): MaterialFaceEditResult {
  if (Object.hasOwn(intent ?? {}, 'parametric') && typeof intent.parametric !== 'boolean')
    throw Error('参考面保存参数设置无效。');
  const { parametric: _, ...recipe } = intent ?? {};
  return intent?.parametric
    ? appendMaterialReferenceFaceGroup(doc, recipe)
    : buildMaterialReferenceFace(doc, recipe);
}
