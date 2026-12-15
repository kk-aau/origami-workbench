import type { Doc } from './types';
import { materialFaceFail as fail, type CheckedMaterial, type MaterialFaceEditResult } from './materialFaceCommon';
import { appendMaterialTraceGroup } from './materialCurveModel';
import {
  type MaterialFaceTraceIntent, type MaterialFaceRayIntent, buildMaterialTraceFaces,
  buildMaterialTraceRay,
} from './materialOperations/trace';

export {
  type MaterialFaceTraceIntent, type MaterialFaceRayIntent, MATERIAL_TRACE_LIMITS,
  buildMaterialTrace, buildMaterialSegment,
} from './materialOperations/trace';

export function traceMaterialFaces(doc: Doc, old: CheckedMaterial, intent: MaterialFaceTraceIntent): MaterialFaceEditResult {
  if (Object.hasOwn(intent ?? {}, 'parametric')) {
    if (typeof intent.parametric !== 'boolean')
      fail('保存参数设置必须为布尔值。');
    if (intent.parametric)
      return appendMaterialTraceGroup(doc, intent);
    const { parametric: _, ...recipe } = intent;
    return buildMaterialTraceFaces(doc, old, recipe);
  }
  return buildMaterialTraceFaces(doc, old, intent);
}

export function traceMaterialRay(doc: Doc, old: CheckedMaterial, intent: MaterialFaceRayIntent): MaterialFaceEditResult {
  if (Object.hasOwn(intent ?? {}, 'parametric')) {
    if (typeof intent.parametric !== 'boolean')
      fail('保存参数设置必须为布尔值。');
    if (intent.parametric)
      return appendMaterialTraceGroup(doc, intent);
    const { parametric: _, ...recipe } = intent;
    return buildMaterialTraceRay(doc, old, recipe);
  }
  return buildMaterialTraceRay(doc, old, intent);
}
