import type { Doc } from './types';
import { appendMaterialCurveGroup } from './materialCurveModel';
import type { MaterialCurveIntent } from './materialOperations/curves';

export {
  type MaterialCurve, type MaterialCurveIntent, materialCurveIdentities,
  materialCurveNodeIdentities, materialCurvesWithNodeIdentities, readMaterialCurves,
  sampleMaterialCurves, materialCurvePaths, buildMaterialCurveGeometry,
} from './materialOperations/curves';

export function constructMaterialCurves(doc: Doc, intent: MaterialCurveIntent) {
  return appendMaterialCurveGroup(doc, intent);
}
