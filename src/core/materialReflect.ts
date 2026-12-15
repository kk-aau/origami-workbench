import type { Doc } from './types';
import { materialFaceFail as fail } from './materialFaceCommon';
import { appendMaterialReflectGroup } from './materialCurveModel';
import { type MaterialEdgeReflectIntent, buildMaterialEdgeReflect } from './materialOperations/reflect';

export { type MaterialEdgeReflectIntent, materialReflectSpan, buildMaterialEdgeReflect } from './materialOperations/reflect';

/** Reflect one finite material crease, then subdivide material identities.
 * The source remains unchanged. Never reuse ordinary duplicate trimming. */
export function reflectMaterialEdge(doc: Doc, intent: MaterialEdgeReflectIntent) {
  if (Object.hasOwn(intent ?? {}, 'parametric') && typeof intent.parametric !== 'boolean')
    fail('保存参数设置必须为布尔值。');
  const { parametric: _, ...recipe } = intent ?? {};
  return intent?.parametric
    ? appendMaterialReflectGroup(doc, recipe)
    : buildMaterialEdgeReflect(doc, recipe);
}
